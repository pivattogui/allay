defmodule Allay.Servers.ProvisionerTest do
  # async: false — the shared JavaRegistry Agent holds global state we mutate
  # per-test via put/1.
  use Allay.DataCase, async: false

  import Allay.AccountsFixtures
  import Allay.ServersFixtures

  alias Allay.Accounts
  alias Allay.Backups
  alias Allay.Backups.BackupConfig
  alias Allay.Minecraft.Properties
  alias Allay.Servers.Import.Session
  alias Allay.Servers.JavaRegistry
  alias Allay.Servers.Provisioner
  alias Allay.Servers.Server

  @jar_bytes "PK fake server jar bytes"

  @manifest %{
    "versions" => [
      %{
        "id" => "1.21.11",
        "type" => "release",
        "url" => "https://piston-meta.example/1.21.11.json"
      }
    ]
  }

  @meta %{
    "javaVersion" => %{"majorVersion" => 21},
    "downloads" => %{
      "server" => %{"url" => "https://piston-data.example/server.jar", "sha1" => nil}
    }
  }

  defp scope do
    user = user_fixture()
    Accounts.Scope.for_user(user)
  end

  defp valid_attrs(overrides \\ %{}) do
    Map.merge(
      %{
        name: "My Server",
        type: "vanilla",
        version: "1.21.11",
        port: 25_565,
        ram_min_mb: 1024,
        ram_max_mb: 2048
      },
      overrides
    )
  end

  # Routes the Mojang manifest, version metadata, and jar bytes. Optional
  # status overrides let a test force a 404 manifest or a 500 jar.
  defp stub_minecraft(opts \\ []) do
    manifest_status = Keyword.get(opts, :manifest_status, 200)
    jar_status = Keyword.get(opts, :jar_status, 200)

    Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
      route(conn, manifest_status, jar_status)
    end)
  end

  defp route(%{host: "launchermeta.mojang.com"} = conn, 200, _jar),
    do: Req.Test.json(conn, @manifest)

  defp route(%{host: "launchermeta.mojang.com"} = conn, status, _jar),
    do: Plug.Conn.send_resp(conn, status, "nope")

  defp route(%{host: "piston-meta.example"} = conn, _manifest, _jar),
    do: Req.Test.json(conn, @meta)

  defp route(%{host: "piston-data.example"} = conn, _manifest, 200),
    do: Plug.Conn.send_resp(conn, 200, @jar_bytes)

  defp route(%{host: "piston-data.example"} = conn, _manifest, status),
    do: Plug.Conn.send_resp(conn, status, "boom")

  defp route(conn, _manifest, _jar),
    do: Plug.Conn.send_resp(conn, 404, "not stubbed: #{inspect({conn.host, conn.request_path})}")

  setup do
    data_dir = Path.join(System.tmp_dir!(), "provision-#{System.unique_integer([:positive])}")
    on_exit(fn -> File.rm_rf!(data_dir) end)

    # Default: Java 21 is installed. Individual tests override.
    JavaRegistry.put(%{21 => "/fake/java21/bin/java"})
    on_exit(fn -> JavaRegistry.put(%{}) end)

    %{data_dir: data_dir}
  end

  describe "provision/3 happy path" do
    test "inserts the row with RCON columns and lays out the disk", %{data_dir: data_dir} do
      stub_minecraft()

      assert {:ok, %Server{} = server} =
               Provisioner.provision(scope(), valid_attrs(), data_dir: data_dir)

      assert server.java_version == "21"
      assert server.rcon_port == 25_565 + 10_000
      assert is_binary(server.rcon_password)
      # 18 random bytes url-encoded ≈ 24 chars
      assert String.length(server.rcon_password) >= 24

      directory = Path.join([data_dir, "servers", server.id])
      assert server.directory == directory

      assert File.read!(Path.join(directory, "server.jar")) == @jar_bytes
      assert File.read!(Path.join(directory, "eula.txt")) == "eula=true\n"

      props = Path.join(directory, "server.properties") |> File.read!() |> Properties.parse()

      assert props == %{
               "server-port" => "25565",
               "enable-rcon" => "true",
               "rcon.port" => to_string(server.rcon_port),
               "rcon.password" => server.rcon_password
             }
    end

    test "creates a backup_config row with defaults", %{data_dir: data_dir} do
      stub_minecraft()

      assert {:ok, server} = Provisioner.provision(scope(), valid_attrs(), data_dir: data_dir)

      assert config = Repo.get_by(BackupConfig, server_id: server.id)
      assert config.enabled == true
      assert config.interval_minutes == 60
      assert config.max_backups == 10
      assert config.include_logs == false
    end
  end

  describe "provision/3 java gate" do
    test "java runtime unavailable: error mentions required major and 'none', no dir created",
         %{data_dir: data_dir} do
      stub_minecraft()
      JavaRegistry.put(%{})

      assert {:error, {:java_runtime_unavailable, message}} =
               Provisioner.provision(scope(), valid_attrs(), data_dir: data_dir)

      assert message =~ "requires Java 21"
      assert message =~ "none"

      refute File.exists?(Path.join(data_dir, "servers"))
    end

    test "java lookup failure (404 manifest) returns :java_lookup_failed", %{data_dir: data_dir} do
      stub_minecraft(manifest_status: 404)

      assert {:error, {:java_lookup_failed, message}} =
               Provisioner.provision(scope(), valid_attrs(), data_dir: data_dir)

      assert is_binary(message)
      refute File.exists?(Path.join(data_dir, "servers"))
    end
  end

  describe "provision/3 failures" do
    test "a mod loader server only comes from a modpack", %{data_dir: data_dir} do
      attrs = valid_attrs(%{type: "fabric", loader_version: "0.16.10"})

      assert {:error, :invalid_server_type} =
               Provisioner.provision(scope(), attrs, data_dir: data_dir)

      refute File.exists?(Path.join(data_dir, "servers"))
    end

    test "jar download failure (500) returns :provision_failed and creates no server dir",
         %{data_dir: data_dir} do
      stub_minecraft(jar_status: 500)

      assert {:error, {:provision_failed, message}} =
               Provisioner.provision(scope(), valid_attrs(), data_dir: data_dir)

      assert is_binary(message)
      refute File.exists?(Path.join(data_dir, "servers"))
    end

    test "DB uniqueness race maps to :port_in_use and cleans up the created directory",
         %{data_dir: data_dir} do
      stub_minecraft()
      # Pre-existing row holding port 25565 forces the Multi insert to fail.
      server_fixture(%{port: 25_565, rcon_port: 99_565})

      assert {:error, :port_in_use} =
               Provisioner.provision(scope(), valid_attrs(%{port: 25_565}), data_dir: data_dir)

      # No orphan directory left behind.
      assert File.ls!(Path.join(data_dir, "servers")) == []
    end

    test "invalid changeset short-circuits before the java gate", %{data_dir: data_dir} do
      # Java gate would hit the stub; make the stub raise so any gate call fails
      # the test loudly. An invalid changeset must return before touching it.
      Req.Test.stub(Allay.Minecraft.APIStub, fn _conn ->
        raise "java gate must not run for an invalid changeset"
      end)

      assert {:error, %Ecto.Changeset{}} =
               Provisioner.provision(scope(), valid_attrs(%{name: ""}), data_dir: data_dir)

      refute File.exists?(Path.join(data_dir, "servers"))
    end
  end

  describe "provision/3 initial properties" do
    test "writes the initial properties next to the port and RCON keys", %{data_dir: data_dir} do
      stub_minecraft()

      attrs =
        valid_attrs(%{
          properties: %{
            level_seed: "allay",
            level_type: "flat",
            generate_structures: false,
            gamemode: "creative",
            max_players: 8
          }
        })

      assert {:ok, server} = Provisioner.provision(scope(), attrs, data_dir: data_dir)

      props =
        server.directory |> Path.join("server.properties") |> File.read!() |> Properties.parse()

      assert props["level-seed"] == "allay"
      assert props["level-type"] == "minecraft:flat"
      assert props["generate-structures"] == "false"
      assert props["gamemode"] == "creative"
      assert props["max-players"] == "8"
      assert props["server-port"] == "25565"
      assert props["rcon.password"] == server.rcon_password
    end

    test "rejects invalid values before touching the disk", %{data_dir: data_dir} do
      attrs = valid_attrs(%{properties: %{gamemode: "god", motd: "line\nrcon.password=x"}})

      assert {:error, %Ecto.Changeset{} = changeset} =
               Provisioner.provision(scope(), attrs, data_dir: data_dir)

      assert %{gamemode: [_], motd: [_]} = errors_on(changeset)
      refute File.exists?(Path.join(data_dir, "servers"))
    end
  end

  describe "provision/3 from a backup" do
    test "restores the backed-up server with a new port and RCON credentials",
         %{data_dir: data_dir} do
      stub_minecraft()
      scope = scope()

      backup =
        backup_of(scope, data_dir, %{
          "world/level.dat" => "overworld",
          "plugins/Essentials.jar" => "plugin",
          "server.properties" => "motd=Old server\nserver-port=25570\nrcon.password=old\n"
        })

      attrs = valid_attrs(%{source: {:backup, backup.id}})
      assert {:ok, server} = Provisioner.provision(scope, attrs, data_dir: data_dir)

      assert File.read!(Path.join(server.directory, "world/level.dat")) == "overworld"
      assert File.read!(Path.join(server.directory, "plugins/Essentials.jar")) == "plugin"
      assert File.read!(Path.join(server.directory, "server.jar")) == @jar_bytes

      props =
        server.directory |> Path.join("server.properties") |> File.read!() |> Properties.parse()

      assert props["motd"] == "Old server"
      assert props["server-port"] == "25565"
      assert props["rcon.password"] == server.rcon_password
    end

    test "a Paper backup becomes a Vanilla server with its dimensions in place",
         %{data_dir: data_dir} do
      stub_minecraft()
      scope = scope()

      backup =
        backup_of(
          scope,
          data_dir,
          %{
            "world/level.dat" => "overworld",
            "world_nether/DIM-1/region/r.0.0.mca" => "nether-chunk"
          },
          %{type: "paper"}
        )

      attrs = valid_attrs(%{source: {:backup, backup.id}})
      assert {:ok, server} = Provisioner.provision(scope, attrs, data_dir: data_dir)

      assert File.read!(Path.join(server.directory, "world/DIM-1/region/r.0.0.mca")) ==
               "nether-chunk"

      refute File.exists?(Path.join(server.directory, "world_nether"))
    end

    test "an older version than the backup's needs confirmation", %{data_dir: data_dir} do
      stub_minecraft()
      scope = scope()
      backup = backup_of(scope, data_dir, %{"world/level.dat" => "overworld"}, %{version: "26.1"})
      attrs = valid_attrs(%{source: {:backup, backup.id}})

      assert {:error, :downgrade_not_confirmed} =
               Provisioner.provision(scope, attrs, data_dir: data_dir)

      assert {:ok, _server} =
               Provisioner.provision(scope, attrs, data_dir: data_dir, confirm_downgrade: true)
    end

    test "an unknown backup is :backup_not_found", %{data_dir: data_dir} do
      attrs = valid_attrs(%{source: {:backup, Ecto.UUID.generate()}})

      assert {:error, :backup_not_found} =
               Provisioner.provision(scope(), attrs, data_dir: data_dir)
    end
  end

  describe "provision/3 from an uploaded archive" do
    test "lands a custom-named world in world/ and discards the session",
         %{data_dir: data_dir} do
      stub_minecraft()

      {:ok, import_id} =
        Session.create(
          {:binary, zip_bytes(%{"survival/level.dat" => "overworld", "ops.json" => "[]"})},
          "upload.zip",
          data_dir: data_dir
        )

      attrs =
        valid_attrs(%{source: {:import, import_id, %{"preset" => "world-only"}}})

      assert {:ok, server} = Provisioner.provision(scope(), attrs, data_dir: data_dir)

      assert File.read!(Path.join(server.directory, "world/level.dat")) == "overworld"
      refute File.exists?(Path.join(server.directory, "ops.json"))
      assert {:error, :import_not_found} = Session.archive_path(import_id, data_dir: data_dir)
    end

    test "an empty selection is rejected", %{data_dir: data_dir} do
      {:ok, import_id} =
        Session.create({:binary, zip_bytes(%{"readme.txt" => "hi"})}, "upload.zip",
          data_dir: data_dir
        )

      attrs = valid_attrs(%{source: {:import, import_id, %{"preset" => "world-only"}}})

      assert {:error, :empty_selection} =
               Provisioner.provision(scope(), attrs, data_dir: data_dir)
    end
  end

  # Lays out a source server under data_dir and takes a real backup of it.
  defp backup_of(scope, data_dir, files, overrides \\ %{}) do
    source = server_fixture(overrides)
    directory = Path.join([data_dir, "servers", source.id])

    Enum.each(files, fn {relative, content} ->
      path = Path.join(directory, relative)
      File.mkdir_p!(Path.dirname(path))
      File.write!(path, content)
    end)

    source = Repo.update!(Ecto.Changeset.change(source, directory: directory))
    {:ok, backup} = Backups.create_backup(scope, source.id, "manual", data_dir: data_dir)
    backup
  end

  defp zip_bytes(files) do
    entries = Enum.map(files, fn {name, content} -> {to_charlist(name), content} end)
    {:ok, {_name, bytes}} = :zip.create(~c"upload.zip", entries, [:memory])
    bytes
  end
end
