defmodule Allay.Servers.ModpackInstallTest do
  # async: false — the install runs in a supervised task, so stubs and the
  # database are shared, and JavaRegistry is a global Agent.
  use Allay.DataCase, async: false

  import Allay.AccountsFixtures

  @moduletag :capture_log

  alias Allay.Accounts.Scope
  alias Allay.Repo
  alias Allay.Runtime.Event
  alias Allay.Servers
  alias Allay.Servers.Import.Session
  alias Allay.Servers.InstallProgress
  alias Allay.Servers.JavaRegistry
  alias Allay.Servers.ModpackInstall
  alias Allay.Servers.Server

  import Allay.FakeModpackWorld

  @mod_bytes Allay.FakeModpackWorld.mod_bytes()

  setup do
    data_dir =
      Path.join(System.tmp_dir!(), "modpack-install-#{System.unique_integer([:positive])}")

    File.mkdir_p!(data_dir)
    JavaRegistry.put(%{21 => fake_java()})
    Req.Test.set_req_test_to_shared()

    on_exit(fn ->
      Req.Test.set_req_test_to_private()
      JavaRegistry.put(%{})
      File.rm_rf!(data_dir)
    end)

    %{data_dir: data_dir, scope: Scope.for_user(user_fixture())}
  end

  defp attrs(source) do
    %{
      name: "Modded",
      port: 25_570,
      ram_min_mb: 1024,
      ram_max_mb: 4096,
      eula_accepted: true,
      source: source,
      properties: %{}
    }
  end

  describe "a modpack from Modrinth" do
    test "creates the server at once and installs it in the background", ctx do
      stub_world(mrpack())

      assert {:ok, %Server{install_state: "installing"} = server} =
               Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
                 data_dir: ctx.data_dir
               )

      assert server.type == "neoforge"
      assert server.version == "1.21.1"
      assert server.modpack["name"] == "Test Pack"

      installed = await_install(server.id)
      assert installed.install_state == nil
      assert installed.loader_version == "21.1.268"
      assert installed.java_version == "21"

      dir = installed.directory
      assert File.read!(Path.join(dir, "mods/server-mod.jar")) == @mod_bytes
      refute File.exists?(Path.join(dir, "mods/client-only.jar"))
      assert File.read!(Path.join(dir, "config/pack.toml")) == "from overrides"

      assert File.exists?(
               Path.join(dir, "libraries/net/neoforged/neoforge/21.1.268/unix_args.txt")
             )

      assert File.read!(Path.join(dir, "eula.txt")) == "eula=true\n"

      properties = File.read!(Path.join(dir, "server.properties"))
      assert properties =~ "level-type=minecraft\\:flat"
      assert properties =~ "server-port=25570"
      assert properties =~ "enable-rcon=true"

      refute File.exists?(ModpackInstall.pack_path(server.id, ctx.data_dir))
      assert InstallProgress.get(server.id) == nil
    end

    test "a file the pack ships in its overrides wins over the download at its path", ctx do
      stub_world(mrpack(overrides: [{~c"overrides/mods/server-mod.jar", "patched by the pack"}]))

      {:ok, server} =
        Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
          data_dir: ctx.data_dir
        )

      installed = await_install(server.id)

      assert File.read!(Path.join(installed.directory, "mods/server-mod.jar")) ==
               "patched by the pack"
    end

    test "publishes progress and the final state on the server topic", ctx do
      stub_world(mrpack())

      {:ok, server} =
        Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
          data_dir: ctx.data_dir
        )

      Phoenix.PubSub.subscribe(Allay.PubSub, Event.topic(server.id))
      await_install(server.id)

      assert_receive %Event{type: :install, data: %{state: :ready}}, 5_000
    end

    test "fails with the reason, keeps the pack and retries from it", ctx do
      stub_world(mrpack(mod_sha512: String.duplicate("0", 128)))

      {:ok, server} =
        Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
          data_dir: ctx.data_dir
        )

      failed = await_install(server.id)
      assert failed.install_state == "failed"
      assert failed.install_error =~ "does not match its published sha512"
      assert File.exists?(ModpackInstall.pack_path(server.id, ctx.data_dir))

      assert Servers.start_server(ctx.scope, server.id) == {:error, :install_failed}

      # The pack kept from the first attempt is used again; fix the mod it
      # could not verify by serving a pack that lists the right digest.
      File.rm!(ModpackInstall.pack_path(server.id, ctx.data_dir))
      stub_world(mrpack())

      assert {:ok, %Server{install_state: "installing"}} =
               Servers.retry_install(ctx.scope, server.id, data_dir: ctx.data_dir)

      assert %Server{install_state: nil} = await_install(server.id)
    end

    test "only a failed install can be retried", ctx do
      stub_world(mrpack())

      {:ok, server} =
        Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
          data_dir: ctx.data_dir
        )

      await_install(server.id)

      assert Servers.retry_install(ctx.scope, server.id, data_dir: ctx.data_dir) ==
               {:error, :install_not_failed}
    end

    test "a version from another project is refused", ctx do
      stub_world(mrpack())

      assert Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "other", "v2"}}),
               data_dir: ctx.data_dir
             ) == {:error, :modpack_not_found}

      refute Repo.exists?(Server)
    end

    test "a version made only for a client is refused before the server exists", ctx do
      stub_world(mrpack(), environment: "client_only")

      assert {:error, {:invalid_modpack, message}} =
               Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
                 data_dir: ctx.data_dir
               )

      assert message =~ "client"
      refute Repo.exists?(Server)
    end

    test "a missing Java is refused before the server exists", ctx do
      JavaRegistry.put(%{})
      stub_world(mrpack())

      assert {:error, {:java_runtime_unavailable, _message}} =
               Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
                 data_dir: ctx.data_dir
               )

      refute Repo.exists?(Server)
    end

    test "the loader installer's failure is the install error", ctx do
      stub_world(mrpack(), installer: "echo 'Could not download minecraft'\nexit 1\n")

      {:ok, server} =
        Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
          data_dir: ctx.data_dir
        )

      failed = await_install(server.id)
      assert failed.install_state == "failed"
      assert failed.install_error =~ "Could not download minecraft"
    end
  end

  describe "an uploaded .mrpack" do
    test "installs from the staged file and frees the upload", ctx do
      stub_world(mrpack())

      {:ok, import_id} =
        Session.create({:binary, mrpack()}, "pack.mrpack", data_dir: ctx.data_dir)

      assert {:ok, %Server{install_state: "installing", loader_version: "21.1.268"} = server} =
               Servers.create_server(ctx.scope, attrs({:modpack, {:upload, import_id}}),
                 data_dir: ctx.data_dir
               )

      assert server.modpack == %{
               "source" => "upload",
               "name" => "Test Pack",
               "version_number" => "2.0.0"
             }

      assert Session.archive_path(import_id, data_dir: ctx.data_dir) ==
               {:error, :import_not_found}

      assert %Server{install_state: nil} = await_install(server.id)
    end

    test "installs a Fabric pack with Fabric's launcher as server.jar", ctx do
      fabric_pack = mrpack(loader: {"fabric-loader", "0.16.10"})
      stub_world(fabric_pack)

      {:ok, import_id} =
        Session.create({:binary, fabric_pack}, "pack.mrpack", data_dir: ctx.data_dir)

      assert {:ok, %Server{type: "fabric", loader_version: "0.16.10"} = server} =
               Servers.create_server(ctx.scope, attrs({:modpack, {:upload, import_id}}),
                 data_dir: ctx.data_dir
               )

      installed = await_install(server.id)
      assert installed.install_state == nil
      assert File.read!(Path.join(installed.directory, "server.jar")) == "fabric launcher"
      assert File.read!(Path.join(installed.directory, "mods/server-mod.jar")) == @mod_bytes
      assert File.read!(Path.join(installed.directory, "config/pack.toml")) == "from overrides"
    end

    test "a pack that is not a .mrpack is refused before the server exists", ctx do
      {:ok, import_id} =
        Session.create({:binary, "not a zip"}, "pack.mrpack", data_dir: ctx.data_dir)

      assert {:error, {:invalid_modpack, _message}} =
               Servers.create_server(ctx.scope, attrs({:modpack, {:upload, import_id}}),
                 data_dir: ctx.data_dir
               )

      refute Repo.exists?(Server)
    end
  end

  test "deleting a failed modpack server removes its kept pack", ctx do
    stub_world(mrpack(mod_sha512: String.duplicate("0", 128)))

    {:ok, server} =
      Servers.create_server(ctx.scope, attrs({:modpack, {:modrinth, "pack", "v2"}}),
        data_dir: ctx.data_dir
      )

    await_install(server.id)
    assert File.exists?(ModpackInstall.pack_path(server.id, ctx.data_dir))

    assert :ok = Servers.delete_server(ctx.scope, server.id, data_dir: ctx.data_dir)
    refute File.exists?(ModpackInstall.pack_path(server.id, ctx.data_dir))
  end
end
