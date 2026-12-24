defmodule Allay.FakeModpackWorld do
  @moduledoc """
  What a modpack install talks to, faked for tests: Mojang's metadata (for
  the Java gate), Modrinth's API and CDN serving one pack (project `pack`,
  version `v2`), NeoForge's Maven serving an "installer" that
  `fake_installer_java.sh` runs as a shell script, and Fabric Meta serving
  Fabric's launcher.

  Stubs go through `Req.Test`; the install runs in a supervised task, so
  tests set `Req.Test.set_req_test_to_shared/0`.
  """

  import ExUnit.Assertions

  @fake_java Path.expand("fake_installer_java.sh", __DIR__)
  @mod_bytes "PK pretend mod"
  @mod_sha512 :crypto.hash(:sha512, "PK pretend mod") |> Base.encode16(case: :lower)
  @neoforge_installer """
  mkdir -p libraries/net/neoforged/neoforge/21.1.268
  touch libraries/net/neoforged/neoforge/21.1.268/unix_args.txt
  echo "The server installed successfully"
  """

  def fake_java, do: @fake_java
  def mod_bytes, do: @mod_bytes

  @doc """
  Waits for the running modpack installs, tasks under
  `Allay.Servers.InstallSupervisor`, to end and answers `server_id`'s row.
  """
  def await_install(server_id) do
    for pid <- Task.Supervisor.children(Allay.Servers.InstallSupervisor) do
      ref = Process.monitor(pid)
      assert_receive {:DOWN, ^ref, :process, ^pid, _reason}, 10_000
    end

    Allay.Repo.get!(Allay.Servers.Server, server_id)
  end

  @doc """
  A pack listing one server mod and one client-only mod. `opts`: `:loader`
  (its index dependency, NeoForge 21.1.268 unless given), `:mod_sha512` (to
  publish a wrong digest) and `:overrides`, more `{zip_path, content}`
  entries for the pack.
  """
  def mrpack(opts \\ []) do
    mod_sha512 = Keyword.get(opts, :mod_sha512, @mod_sha512)
    loader = Keyword.get(opts, :loader, {"neoforge", "21.1.268"})

    index = %{
      "formatVersion" => 1,
      "game" => "minecraft",
      "versionId" => "2.0.0",
      "name" => "Test Pack",
      "dependencies" => Map.new([{"minecraft", "1.21.1"}, loader]),
      "files" => [
        %{
          "path" => "mods/server-mod.jar",
          "hashes" => %{"sha1" => "unused", "sha512" => mod_sha512},
          "env" => %{"client" => "required", "server" => "required"},
          "downloads" => ["https://cdn.modrinth.com/data/mod/server-mod.jar"],
          "fileSize" => byte_size(@mod_bytes)
        },
        %{
          "path" => "mods/client-only.jar",
          "hashes" => %{"sha512" => "never fetched"},
          "env" => %{"client" => "required", "server" => "unsupported"},
          "downloads" => ["https://cdn.modrinth.com/data/mod/client-only.jar"],
          "fileSize" => 1
        }
      ]
    }

    {:ok, {_name, bytes}} =
      :zip.create(
        ~c"pack.mrpack",
        [
          {~c"modrinth.index.json", Jason.encode!(index)},
          {~c"overrides/config/pack.toml", "from overrides"},
          {~c"server-overrides/server.properties", "level-type=minecraft\\:flat\nserver-port=1\n"}
          | Keyword.get(opts, :overrides, [])
        ],
        [:memory]
      )

    bytes
  end

  @doc """
  Stubs Mojang (for the Java gate), Modrinth's API and CDN, and NeoForge's
  Maven. `opts`: `:installer` (the script the installer runs) and
  `:environment` (where Modrinth says the pack version runs).
  """
  def stub_world(pack_bytes, opts \\ []) do
    world = %{
      pack: pack_bytes,
      pack_sha512: :crypto.hash(:sha512, pack_bytes) |> Base.encode16(case: :lower),
      installer: Keyword.get(opts, :installer, @neoforge_installer),
      environment: Keyword.get(opts, :environment, "client_and_server")
    }

    Req.Test.stub(Allay.Minecraft.APIStub, &route(&1, {&1.host, &1.request_path}, world))
  end

  defp route(conn, {"launchermeta.mojang.com", _path}, _world) do
    Req.Test.json(conn, %{
      "versions" => [
        %{
          "id" => "1.21.1",
          "type" => "release",
          "url" => "https://piston-meta.example/1.21.1.json"
        }
      ]
    })
  end

  defp route(conn, {"piston-meta.example", _path}, _world),
    do: Req.Test.json(conn, %{"javaVersion" => %{"majorVersion" => 21}})

  defp route(conn, {"api.modrinth.com", "/v2/version/v2"}, world) do
    Req.Test.json(conn, %{
      "id" => "v2",
      "project_id" => "pack",
      "version_number" => "2.0.0",
      "loaders" => ["neoforge"],
      "game_versions" => ["1.21.1"],
      "environment" => world.environment,
      "files" => [
        %{
          "url" => "https://cdn.modrinth.com/data/pack/versions/v2/pack.mrpack",
          "filename" => "pack.mrpack",
          "primary" => true,
          "size" => byte_size(world.pack),
          "hashes" => %{"sha512" => world.pack_sha512}
        }
      ]
    })
  end

  defp route(conn, {"api.modrinth.com", "/v2/project/pack"}, _world) do
    Req.Test.json(conn, %{
      "id" => "pack",
      "slug" => "test-pack",
      "title" => "Test Pack",
      "icon_url" => "https://cdn.modrinth.com/data/pack/icon.png"
    })
  end

  defp route(conn, {"cdn.modrinth.com", "/data/pack/versions/v2/pack.mrpack"}, world),
    do: Plug.Conn.send_resp(conn, 200, world.pack)

  defp route(conn, {"cdn.modrinth.com", "/data/mod/server-mod.jar"}, _world),
    do: Plug.Conn.send_resp(conn, 200, @mod_bytes)

  defp route(conn, {"meta.fabricmc.net", "/v2/versions/installer"}, _world),
    do: Req.Test.json(conn, [%{"version" => "1.0.1", "stable" => true}])

  defp route(conn, {"meta.fabricmc.net", _launcher_path}, _world),
    do: Plug.Conn.send_resp(conn, 200, "fabric launcher")

  defp route(conn, {"maven.neoforged.net", path}, world) do
    if String.ends_with?(path, ".sha1"),
      do:
        Plug.Conn.send_resp(
          conn,
          200,
          :crypto.hash(:sha, world.installer) |> Base.encode16(case: :lower)
        ),
      else: Plug.Conn.send_resp(conn, 200, world.installer)
  end

  defp route(conn, other, _world),
    do: Plug.Conn.send_resp(conn, 404, "not stubbed: #{inspect(other)}")
end
