defmodule Allay.Minecraft.MrpackTest do
  use ExUnit.Case, async: true

  alias Allay.Minecraft.Mrpack

  setup do
    dir = Path.join(System.tmp_dir!(), "mrpack-#{System.unique_integer([:positive])}")
    File.mkdir_p!(Path.join(dir, "server"))
    on_exit(fn -> File.rm_rf!(dir) end)
    %{dir: dir, server_dir: Path.join(dir, "server")}
  end

  defp write_mrpack(dir, index, entries \\ []) do
    path = Path.join(dir, "pack.mrpack")
    index_entry = {~c"modrinth.index.json", Jason.encode!(index)}

    files = [
      index_entry | for({name, content} <- entries, do: {String.to_charlist(name), content})
    ]

    {:ok, _} = :zip.create(String.to_charlist(path), files)
    path
  end

  defp index(overrides \\ %{}) do
    Map.merge(
      %{
        "formatVersion" => 1,
        "game" => "minecraft",
        "versionId" => "1.0.0",
        "name" => "Test Pack",
        "dependencies" => %{"minecraft" => "1.21.1", "neoforge" => "21.1.268"},
        "files" => [
          pack_file("mods/server-mod.jar", %{"client" => "required", "server" => "required"}),
          pack_file("mods/client-only.jar", %{"client" => "required", "server" => "unsupported"}),
          pack_file("mods/optional.jar", %{"client" => "optional", "server" => "optional"}),
          pack_file("config/no-env.toml", nil)
        ]
      },
      overrides
    )
  end

  defp pack_file(path, env, overrides \\ %{}) do
    %{
      "path" => path,
      "hashes" => %{"sha1" => "aa11", "sha512" => "bb22"},
      "downloads" => ["https://cdn.modrinth.com/data/x/#{Path.basename(path)}"],
      "fileSize" => 10
    }
    |> then(&if(env, do: Map.put(&1, "env", env), else: &1))
    |> Map.merge(overrides)
  end

  describe "read/1" do
    test "reads the versions and the files a dedicated server needs", %{dir: dir} do
      assert {:ok, pack} = dir |> write_mrpack(index()) |> Mrpack.read()

      assert pack.name == "Test Pack"
      assert pack.version_id == "1.0.0"
      assert pack.minecraft_version == "1.21.1"
      assert pack.loader == "neoforge"
      assert pack.loader_version == "21.1.268"

      assert Enum.map(pack.files, & &1.path) ==
               ["mods/server-mod.jar", "mods/optional.jar", "config/no-env.toml"]

      assert hd(pack.files).digest == {:sha512, "bb22"}
      assert hd(pack.files).url == "https://cdn.modrinth.com/data/x/server-mod.jar"
    end

    test "maps each loader dependency to the server type", %{dir: dir} do
      for {key, loader} <- [
            {"fabric-loader", "fabric"},
            {"forge", "forge"},
            {"neoforge", "neoforge"}
          ] do
        path =
          write_mrpack(dir, index(%{"dependencies" => %{"minecraft" => "1.20.1", key => "1.0"}}))

        assert {:ok, %{loader: ^loader, loader_version: "1.0"}} = Mrpack.read(path)
      end
    end

    test "rejects Quilt, a missing loader and two loaders", %{dir: dir} do
      cases = [
        {%{"minecraft" => "1.20.1", "quilt-loader" => "0.26.0"}, "Quilt"},
        {%{"minecraft" => "1.20.1"}, "does not name a mod loader"},
        {%{"minecraft" => "1.20.1", "forge" => "47.2.0", "fabric-loader" => "0.16.10"},
         "more than one"}
      ]

      for {dependencies, expected} <- cases do
        path = write_mrpack(dir, index(%{"dependencies" => dependencies}))
        assert {:error, message} = Mrpack.read(path)
        assert message =~ expected
      end
    end

    test "rejects other games and format versions", %{dir: dir} do
      assert {:error, message} =
               dir |> write_mrpack(index(%{"formatVersion" => 2})) |> Mrpack.read()

      assert message =~ "format version 2"

      assert {:error, message} =
               dir |> write_mrpack(index(%{"game" => "terraria"})) |> Mrpack.read()

      assert message =~ "terraria"
    end

    test "rejects a file that would land outside the server folder", %{dir: dir} do
      for path <- [
            "../escape.jar",
            "/etc/cron.d/x",
            "mods/../../x.jar",
            "C:/x.jar",
            "..\\escape.jar",
            "mods//x.jar"
          ] do
        pack = write_mrpack(dir, index(%{"files" => [pack_file(path, nil)]}))
        assert {:error, message} = Mrpack.read(pack)
        assert message =~ "outside the server folder"
      end
    end

    test "reads Windows separators as folders", %{dir: dir} do
      pack = write_mrpack(dir, index(%{"files" => [pack_file("mods\\x.jar", nil)]}))

      assert {:ok, %{files: [%{path: "mods/x.jar"}]}} = Mrpack.read(pack)
    end

    test "only downloads from the hosts Modrinth allows, over https", %{dir: dir} do
      for url <- [
            "https://evil.example/x.jar",
            "http://cdn.modrinth.com/x.jar",
            "https://169.254.169.254/latest"
          ] do
        pack =
          write_mrpack(
            dir,
            index(%{"files" => [pack_file("mods/x.jar", nil, %{"downloads" => [url]})]})
          )

        assert {:error, message} = Mrpack.read(pack)
        assert message =~ "not hosted on a site Modrinth allows"
      end

      allowed =
        pack_file("mods/x.jar", nil, %{
          "downloads" => ["https://evil.example/x.jar", "https://github.com/a/b/releases/x.jar"]
        })

      assert {:ok, %{files: [%{url: "https://github.com/a/b/releases/x.jar"}]}} =
               dir |> write_mrpack(index(%{"files" => [allowed]})) |> Mrpack.read()
    end

    test "falls back to sha1 and refuses a file without a hash", %{dir: dir} do
      sha1_only = pack_file("mods/x.jar", nil, %{"hashes" => %{"sha1" => "aa11"}})

      assert {:ok, %{files: [%{digest: {:sha1, "aa11"}}]}} =
               dir |> write_mrpack(index(%{"files" => [sha1_only]})) |> Mrpack.read()

      no_hash = pack_file("mods/x.jar", nil, %{"hashes" => %{}})

      assert {:error, message} =
               dir |> write_mrpack(index(%{"files" => [no_hash]})) |> Mrpack.read()

      assert message =~ "no sha1 or sha512"
    end

    test "a zip without an index or a file that is not a zip", %{dir: dir} do
      path = Path.join(dir, "plain.zip")
      {:ok, _} = :zip.create(String.to_charlist(path), [{~c"readme.txt", "hi"}])
      assert {:error, message} = Mrpack.read(path)
      assert message =~ "no modrinth.index.json"

      broken = Path.join(dir, "broken.mrpack")
      File.write!(broken, "not a zip")
      assert {:error, message} = Mrpack.read(broken)
      assert message =~ "not a readable zip"
    end
  end

  describe "extract_overrides/2" do
    test "copies overrides, then lets server-overrides replace them", ctx do
      path =
        write_mrpack(ctx.dir, index(), [
          {"overrides/config/pack.toml", "client and server"},
          {"overrides/config/only-overrides.toml", "kept"},
          {"server-overrides/config/pack.toml", "server wins"},
          {"client-overrides/options.txt", "client only"},
          {"overrides/", ""}
        ])

      assert :ok = Mrpack.extract_overrides(path, ctx.server_dir)

      assert File.read!(Path.join(ctx.server_dir, "config/pack.toml")) == "server wins"
      assert File.read!(Path.join(ctx.server_dir, "config/only-overrides.toml")) == "kept"
      refute File.exists?(Path.join(ctx.server_dir, "options.txt"))
    end

    test "writes nothing when an override would escape the server folder", ctx do
      path =
        write_mrpack(ctx.dir, index(), [
          {"overrides/config/fine.toml", "fine"},
          {"overrides/../escape.txt", "escaped"}
        ])

      assert {:error, message} = Mrpack.extract_overrides(path, ctx.server_dir)
      assert message =~ "outside the server folder"
      assert File.ls!(ctx.server_dir) == []
      refute File.exists?(Path.join(ctx.dir, "escape.txt"))
    end
  end

  test "safe_path?/1" do
    assert Mrpack.safe_path?("mods/a.jar")
    assert Mrpack.safe_path?("config/sub dir/a b.toml")
    refute Mrpack.safe_path?("")
    refute Mrpack.safe_path?("./mods/a.jar")
    refute Mrpack.safe_path?("mods/")
    refute Mrpack.safe_path?(nil)
  end
end
