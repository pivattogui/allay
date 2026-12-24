defmodule Allay.Minecraft.LoadersTest do
  use ExUnit.Case, async: true

  alias Allay.Minecraft.Loaders

  @fake_java Path.expand("../../support/fake_installer_java.sh", __DIR__)

  setup do
    root = Path.join(System.tmp_dir!(), "loaders-#{System.unique_integer([:positive])}")
    directory = Path.join(root, "server")
    File.mkdir_p!(directory)
    on_exit(fn -> File.rm_rf!(root) end)
    %{data_dir: Path.join(root, "data"), directory: directory}
  end

  # Serves `installer` (a shell script run by the fake java) at its Maven
  # path, with the sha1 the repository would publish.
  defp stub_maven(installer, opts \\ []) do
    sha1 = Keyword.get(opts, :sha1, :crypto.hash(:sha, installer) |> Base.encode16(case: :lower))
    test_pid = self()

    Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
      send(test_pid, {:request, conn.host, conn.request_path})

      if String.ends_with?(conn.request_path, ".sha1"),
        do: Plug.Conn.send_resp(conn, 200, sha1 <> "  installer.jar\n"),
        else: Plug.Conn.send_resp(conn, 200, installer)
    end)
  end

  defp install(loader, mc_version, loader_version, ctx, opts \\ []) do
    Loaders.install(
      loader,
      mc_version,
      loader_version,
      ctx.directory,
      @fake_java,
      [data_dir: ctx.data_dir] ++ opts
    )
  end

  describe "launch_target/3" do
    test "Vanilla, Paper and Fabric start from server.jar" do
      for type <- ["vanilla", "paper", "fabric"] do
        assert Loaders.launch_target(type, "1.21.4", nil) == {:jar, "server.jar"}
      end
    end

    test "Forge starts from its args file from 1.17 and from server.jar before" do
      assert Loaders.launch_target("forge", "1.20.1", "47.2.0") ==
               {:args_file, "libraries/net/minecraftforge/forge/1.20.1-47.2.0/unix_args.txt"}

      assert Loaders.launch_target("forge", "1.20.1", "1.20.1-47.2.0") ==
               {:args_file, "libraries/net/minecraftforge/forge/1.20.1-47.2.0/unix_args.txt"}

      assert Loaders.launch_target("forge", "26.1", "62.0.1") ==
               {:args_file, "libraries/net/minecraftforge/forge/26.1-62.0.1/unix_args.txt"}

      assert Loaders.launch_target("forge", "1.16.5", "36.2.34") == {:jar, "server.jar"}
    end

    test "NeoForge 1.20.1 kept Forge's coordinates" do
      assert Loaders.launch_target("neoforge", "1.21.1", "21.1.268") ==
               {:args_file, "libraries/net/neoforged/neoforge/21.1.268/unix_args.txt"}

      assert Loaders.launch_target("neoforge", "1.20.1", "47.1.106") ==
               {:args_file, "libraries/net/neoforged/forge/1.20.1-47.1.106/unix_args.txt"}
    end
  end

  describe "install/6 for Fabric" do
    test "saves the Fabric Meta launcher for the latest stable installer as server.jar", ctx do
      test_pid = self()

      Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
        send(test_pid, {:request, conn.host, conn.request_path})

        case conn.request_path do
          "/v2/versions/installer" ->
            Req.Test.json(conn, [
              %{"version" => "2.1.0-beta", "stable" => false},
              %{"version" => "2.0.1", "stable" => true}
            ])

          _launcher ->
            Plug.Conn.send_resp(conn, 200, "fabric launcher")
        end
      end)

      assert :ok = install("fabric", "1.21.4", "0.16.10", ctx)

      assert File.read!(Path.join(ctx.directory, "server.jar")) == "fabric launcher"

      assert_received {:request, "meta.fabricmc.net",
                       "/v2/versions/loader/1.21.4/0.16.10/2.0.1/server/jar"}
    end
  end

  describe "install/6 for Forge and NeoForge" do
    test "runs the NeoForge installer and keeps only what it installed", ctx do
      stub_maven("""
      mkdir -p libraries/net/neoforged/neoforge/21.1.268
      touch libraries/net/neoforged/neoforge/21.1.268/unix_args.txt run.sh
      echo log > "$(basename "$0").log"
      echo "The server installed successfully"
      """)

      assert :ok = install("neoforge", "1.21.1", "21.1.268", ctx)

      assert ctx.directory |> File.ls!() |> Enum.sort() == ["libraries", "run.sh"]

      assert_received {:request, "maven.neoforged.net",
                       "/releases/net/neoforged/neoforge/21.1.268/neoforge-21.1.268-installer.jar.sha1"}
    end

    test "turns a pre-1.17 Forge jar into server.jar", ctx do
      stub_maven("""
      touch forge-1.16.5-36.2.34.jar minecraft_server.1.16.5.jar
      """)

      assert :ok = install("forge", "1.16.5", "36.2.34", ctx)

      assert ctx.directory |> File.ls!() |> Enum.sort() ==
               ["minecraft_server.1.16.5.jar", "server.jar"]

      assert_received {:request, "maven.minecraftforge.net",
                       "/net/minecraftforge/forge/1.16.5-36.2.34/forge-1.16.5-36.2.34-installer.jar"}
    end

    test "reports what the installer printed when it fails", ctx do
      stub_maven("""
      echo "Downloading libraries"
      echo "Failed to download net.minecraft:server"
      exit 1
      """)

      assert {:error, message} = install("forge", "1.20.1", "47.2.0", ctx)
      assert message =~ "exited with status 1"
      assert message =~ "Failed to download net.minecraft:server"
    end

    test "fails when the installer leaves no args file", ctx do
      stub_maven("echo done\n")

      assert {:error, message} = install("forge", "1.20.1", "47.2.0", ctx)
      assert message =~ "libraries/net/minecraftforge/forge/1.20.1-47.2.0/unix_args.txt"
    end

    test "passes every output line on and kills an installer that runs too long", ctx do
      stub_maven("""
      echo "Processor: binarypatcher"
      sleep 5
      """)

      test_pid = self()

      assert {:error, message} =
               install("neoforge", "1.21.1", "21.1.268", ctx,
                 installer_timeout_ms: 300,
                 on_output: &send(test_pid, {:output, &1})
               )

      assert message =~ "did not finish in time"
      assert_received {:output, "Processor: binarypatcher"}
    end

    test "refuses an installer that does not match the published sha1", ctx do
      stub_maven("touch nothing\n", sha1: String.duplicate("0", 40))

      assert {:error, message} = install("neoforge", "1.21.1", "21.1.268", ctx)
      assert message =~ "sha1"
      assert File.ls!(ctx.directory) == []
    end

    test "needs a Java runtime", ctx do
      stub_maven("touch nothing\n")

      assert {:error, message} =
               Loaders.install("forge", "1.20.1", "47.2.0", ctx.directory, nil,
                 data_dir: ctx.data_dir
               )

      assert message =~ "No Java runtime"
    end
  end
end
