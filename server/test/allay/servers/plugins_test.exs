defmodule Allay.Servers.PluginsTest do
  use Allay.DataCase, async: false

  import Allay.AccountsFixtures
  import Allay.ServersFixtures

  alias Allay.Accounts.Scope
  alias Allay.FakeModrinth
  alias Allay.Servers
  alias Allay.Servers.OperationLock

  setup do
    tmp = Path.join(System.tmp_dir!(), "plugins-#{System.unique_integer([:positive])}")
    File.mkdir_p!(Path.join(tmp, "plugins"))
    on_exit(fn -> File.rm_rf!(tmp) end)

    server =
      server_fixture(%{type: "paper", version: FakeModrinth.game_version(), directory: tmp})

    %{
      scope: Scope.for_user(user_fixture()),
      server: server,
      plugins_dir: Path.join(tmp, "plugins")
    }
  end

  # LuckPerms 1.0 is installed; 1.1 is newer and requires Vault, which is not.
  defp catalog do
    old_bytes = FakeModrinth.plugin_jar("name: LuckPerms\nversion: 1.0\n")
    new_bytes = FakeModrinth.plugin_jar("name: LuckPerms\nversion: 1.1\n")
    vault_bytes = FakeModrinth.plugin_jar("name: Vault\nversion: 1.7\n")

    %{
      projects: [FakeModrinth.project("lp", "LuckPerms"), FakeModrinth.project("vault", "Vault")],
      versions: [
        FakeModrinth.version("lp-10", "lp", "1.0", old_bytes, published: "2026-01-01T00:00:00Z"),
        FakeModrinth.version("lp-11", "lp", "1.1", new_bytes,
          published: "2026-02-01T00:00:00Z",
          dependencies: [%{"project_id" => "vault", "dependency_type" => "required"}]
        ),
        FakeModrinth.version("vault-17", "vault", "1.7", vault_bytes,
          published: "2025-06-01T00:00:00Z"
        )
      ]
    }
  end

  defp bytes_of(catalog, version_id) do
    Enum.find(catalog.versions, &(&1["id"] == version_id))["bytes"]
  end

  defp with_beta(catalog, version_id, version_number, published) do
    bytes = FakeModrinth.plugin_jar("name: LuckPerms\nversion: #{version_number}\n")

    beta =
      FakeModrinth.version(version_id, "lp", version_number, bytes,
        type: "beta",
        published: published
      )

    update_in(catalog.versions, &[beta | &1])
  end

  describe "list_plugins/2" do
    test "identifies jars on Modrinth, reads descriptors and offers updates", ctx do
      catalog = catalog()
      File.write!(Path.join(ctx.plugins_dir, "lp-1.0.jar"), bytes_of(catalog, "lp-10"))

      File.write!(
        Path.join(ctx.plugins_dir, "Homemade.jar.disabled"),
        FakeModrinth.plugin_jar("name: Homemade\nversion: 0.1\n")
      )

      File.write!(Path.join(ctx.plugins_dir, "notes.txt"), "not a plugin")
      File.mkdir_p!(Path.join(ctx.plugins_dir, "LuckPerms"))
      FakeModrinth.stub(catalog)

      assert {:ok, %{plugins: [homemade, luckperms], catalog_available: true}} =
               Servers.list_plugins(ctx.scope, ctx.server.id)

      assert homemade.name == "Homemade"
      assert homemade.version == "0.1"
      assert homemade.enabled == false
      assert homemade.project == nil
      assert homemade.update == nil

      assert luckperms.name == "LuckPerms"
      assert luckperms.version == "1.0"
      assert luckperms.enabled
      assert luckperms.project.id == "lp"
      assert luckperms.update == %{version_id: "lp-11", version_number: "1.1"}

      assert_received {:modrinth_request, "POST", "/v2/version_files/update", _params}
    end

    test "still lists jars while Modrinth is unreachable", ctx do
      File.write!(
        Path.join(ctx.plugins_dir, "lp-1.0.jar"),
        FakeModrinth.plugin_jar("name: LuckPerms\nversion: 1.0\n")
      )

      FakeModrinth.stub(catalog(), available: false)

      assert {:ok, %{plugins: [plugin], catalog_available: false}} =
               Servers.list_plugins(ctx.scope, ctx.server.id)

      assert plugin.name == "LuckPerms"
      assert plugin.update == nil
    end

    test "a missing plugins folder is an empty list", ctx do
      File.rm_rf!(ctx.plugins_dir)
      FakeModrinth.stub(catalog())

      assert {:ok, %{plugins: [], catalog_available: true}} =
               Servers.list_plugins(ctx.scope, ctx.server.id)

      refute_received {:modrinth_request, _method, _path, _params}
    end

    test "only Paper servers have plugins", ctx do
      vanilla = server_fixture(%{type: "vanilla", directory: ctx.server.directory})

      assert Servers.list_plugins(ctx.scope, vanilla.id) == {:error, :plugins_unsupported}
    end
  end

  describe "search_plugins/3" do
    test "asks for plugins that run on the server's Paper version", ctx do
      FakeModrinth.stub(catalog())

      assert {:ok, hits} = Servers.search_plugins(ctx.scope, ctx.server.id, "")

      assert Enum.map(hits, & &1.project_id) == ["lp", "vault"]

      assert_received {:modrinth_request, "GET", "/v2/search", params}

      assert Jason.decode!(params["facets"]) == [
               ["project_type:plugin"],
               ["categories:paper", "categories:spigot", "categories:bukkit"],
               ["versions:#{FakeModrinth.game_version()}"]
             ]

      assert params["index"] == "downloads"
    end

    test "a query ranks by relevance", ctx do
      FakeModrinth.stub(catalog())

      assert {:ok, _hits} = Servers.search_plugins(ctx.scope, ctx.server.id, "perms")

      assert_received {:modrinth_request, "GET", "/v2/search", params}
      assert params["index"] == "relevance"
    end

    test "an outage is reported", ctx do
      FakeModrinth.stub(catalog(), available: false)

      assert {:error, {:catalog_unavailable, _message}} =
               Servers.search_plugins(ctx.scope, ctx.server.id, "")
    end
  end

  describe "install_plugin/3" do
    test "installs the newest release with its missing dependency", ctx do
      catalog = catalog()
      FakeModrinth.stub(catalog)

      assert {:ok, %{installed: ["lp-1.1.jar", "vault-1.7.jar"], needs_restart: false}} =
               Servers.install_plugin(ctx.scope, ctx.server.id, "lp")

      assert File.read!(Path.join(ctx.plugins_dir, "lp-1.1.jar")) == bytes_of(catalog, "lp-11")

      assert File.read!(Path.join(ctx.plugins_dir, "vault-1.7.jar")) ==
               bytes_of(catalog, "vault-17")
    end

    test "replaces the installed jar of the same project and skips installed dependencies", ctx do
      catalog = catalog()
      File.write!(Path.join(ctx.plugins_dir, "LuckPerms-old.jar"), bytes_of(catalog, "lp-10"))
      File.write!(Path.join(ctx.plugins_dir, "Vault.jar"), bytes_of(catalog, "vault-17"))
      FakeModrinth.stub(catalog)

      assert {:ok, %{installed: ["lp-1.1.jar"]}} =
               Servers.install_plugin(ctx.scope, ctx.server.id, "lp")

      assert ctx.plugins_dir |> File.ls!() |> Enum.sort() == ["Vault.jar", "lp-1.1.jar"]
    end

    test "prefers a release over a newer beta", ctx do
      catalog() |> with_beta("lp-20b", "2.0-beta", "2026-03-01T00:00:00Z") |> FakeModrinth.stub()

      assert {:ok, %{installed: ["lp-1.1.jar" | _dependencies]}} =
               Servers.install_plugin(ctx.scope, ctx.server.id, "lp")
    end

    test "fails when no version runs on the server", ctx do
      catalog = catalog()

      catalog =
        update_in(catalog.versions, fn versions ->
          Enum.map(versions, &Map.put(&1, "game_versions", ["1.8.8"]))
        end)

      FakeModrinth.stub(catalog)

      assert Servers.install_plugin(ctx.scope, ctx.server.id, "lp") ==
               {:error, {:no_compatible_version, "lp"}}
    end

    test "an unknown project is reported", ctx do
      FakeModrinth.stub(catalog())

      assert Servers.install_plugin(ctx.scope, ctx.server.id, "nope") ==
               {:error, :plugin_project_not_found}
    end

    test "a download that does not match its published digest is discarded", ctx do
      catalog = catalog()

      catalog =
        update_in(catalog.versions, fn versions ->
          Enum.map(versions, fn
            %{"id" => "vault-17"} = version ->
              bytes = version["bytes"]

              FakeModrinth.version("vault-17", "vault", "1.7", bytes,
                sha512: String.duplicate("0", 128)
              )

            version ->
              version
          end)
        end)

      FakeModrinth.stub(catalog)

      assert {:error, {:download_failed, message}} =
               Servers.install_plugin(ctx.scope, ctx.server.id, "lp")

      assert message =~ "sha512"
      refute File.exists?(Path.join(ctx.plugins_dir, "vault-1.7.jar"))
    end

    test "waits for no other operation on the server", ctx do
      FakeModrinth.stub(catalog())
      test_pid = self()

      holder =
        start_supervised!(
          {Task,
           fn ->
             OperationLock.run(ctx.server.id, :backup, fn ->
               send(test_pid, :locked)

               receive do
                 :release -> :ok
               end
             end)
           end}
        )

      assert_receive :locked

      assert Servers.install_plugin(ctx.scope, ctx.server.id, "lp") ==
               {:error, {:operation_in_progress, :backup}}

      send(holder, :release)
    end
  end

  describe "update_plugin/3" do
    test "swaps the jar for the newest version", ctx do
      catalog = catalog()
      File.write!(Path.join(ctx.plugins_dir, "lp-1.0.jar"), bytes_of(catalog, "lp-10"))
      FakeModrinth.stub(catalog)

      assert {:ok, %{installed: ["lp-1.1.jar", "vault-1.7.jar"]}} =
               Servers.update_plugin(ctx.scope, ctx.server.id, "lp-1.0.jar")

      assert ctx.plugins_dir |> File.ls!() |> Enum.sort() == ["lp-1.1.jar", "vault-1.7.jar"]
    end

    test "a disabled plugin stays disabled", ctx do
      catalog = catalog()
      File.write!(Path.join(ctx.plugins_dir, "lp-1.0.jar.disabled"), bytes_of(catalog, "lp-10"))
      FakeModrinth.stub(catalog)

      assert {:ok, %{installed: ["lp-1.1.jar.disabled", "vault-1.7.jar"]}} =
               Servers.update_plugin(ctx.scope, ctx.server.id, "lp-1.0.jar.disabled")

      assert ctx.plugins_dir |> File.ls!() |> Enum.sort() ==
               ["lp-1.1.jar.disabled", "vault-1.7.jar"]
    end

    test "offers a release newer releases only, not a newer beta", ctx do
      catalog = with_beta(catalog(), "lp-20b", "2.0-beta", "2026-03-01T00:00:00Z")
      File.write!(Path.join(ctx.plugins_dir, "lp-1.0.jar"), bytes_of(catalog, "lp-10"))
      FakeModrinth.stub(catalog)

      assert {:ok, %{plugins: [luckperms]}} = Servers.list_plugins(ctx.scope, ctx.server.id)
      assert luckperms.update == %{version_id: "lp-11", version_number: "1.1"}

      assert {:ok, %{installed: ["lp-1.1.jar" | _dependencies]}} =
               Servers.update_plugin(ctx.scope, ctx.server.id, "lp-1.0.jar")
    end

    test "offers a beta the newest build", ctx do
      catalog =
        catalog()
        |> with_beta("lp-20b", "2.0-beta", "2026-03-01T00:00:00Z")
        |> with_beta("lp-21b", "2.1-beta", "2026-04-01T00:00:00Z")

      File.write!(Path.join(ctx.plugins_dir, "lp-2.0-beta.jar"), bytes_of(catalog, "lp-20b"))
      FakeModrinth.stub(catalog)

      assert {:ok, %{installed: ["lp-2.1-beta.jar"]}} =
               Servers.update_plugin(ctx.scope, ctx.server.id, "lp-2.0-beta.jar")
    end

    test "reports an up-to-date or unpublished jar", ctx do
      catalog = catalog()
      File.write!(Path.join(ctx.plugins_dir, "lp-1.1.jar"), bytes_of(catalog, "lp-11"))

      File.write!(
        Path.join(ctx.plugins_dir, "Homemade.jar"),
        FakeModrinth.plugin_jar("name: Homemade\n")
      )

      FakeModrinth.stub(catalog)

      assert Servers.update_plugin(ctx.scope, ctx.server.id, "lp-1.1.jar") ==
               {:error, :plugin_up_to_date}

      assert Servers.update_plugin(ctx.scope, ctx.server.id, "Homemade.jar") ==
               {:error, :plugin_not_in_catalog}
    end
  end

  describe "set_plugin_enabled/4 and remove_plugin/3" do
    test "disabling renames the jar and enabling restores it", ctx do
      File.write!(Path.join(ctx.plugins_dir, "Thing.jar"), "jar")

      assert {:ok, %{filename: "Thing.jar.disabled", needs_restart: false}} =
               Servers.set_plugin_enabled(ctx.scope, ctx.server.id, "Thing.jar", false)

      assert {:ok, %{filename: "Thing.jar"}} =
               Servers.set_plugin_enabled(ctx.scope, ctx.server.id, "Thing.jar.disabled", true)

      assert File.ls!(ctx.plugins_dir) == ["Thing.jar"]
    end

    test "does not overwrite a jar with the target name", ctx do
      File.write!(Path.join(ctx.plugins_dir, "Thing.jar"), "enabled copy")
      File.write!(Path.join(ctx.plugins_dir, "Thing.jar.disabled"), "disabled copy")

      assert Servers.set_plugin_enabled(ctx.scope, ctx.server.id, "Thing.jar.disabled", true) ==
               {:error, :plugin_file_exists}
    end

    test "removing deletes the jar and keeps the data folder", ctx do
      File.write!(Path.join(ctx.plugins_dir, "Thing.jar"), "jar")
      File.mkdir_p!(Path.join(ctx.plugins_dir, "Thing"))

      assert {:ok, %{needs_restart: false}} =
               Servers.remove_plugin(ctx.scope, ctx.server.id, "Thing.jar")

      assert File.ls!(ctx.plugins_dir) == ["Thing"]
    end

    test "rejects names outside plugins/ or that are not jars", ctx do
      File.write!(Path.join(ctx.server.directory, "server.jar"), "jar")

      for filename <- ["../server.jar", "..", "notes.txt", ".hidden.jar"] do
        assert Servers.remove_plugin(ctx.scope, ctx.server.id, filename) ==
                 {:error, :invalid_plugin_filename}
      end

      assert Servers.remove_plugin(ctx.scope, ctx.server.id, "Missing.jar") ==
               {:error, :plugin_not_found}

      assert File.exists?(Path.join(ctx.server.directory, "server.jar"))
    end
  end
end
