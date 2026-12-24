defmodule Allay.Runtime.SpecTest do
  use ExUnit.Case, async: true

  alias Allay.Runtime.Spec

  test "uses resource-efficient polling defaults" do
    spec = %Spec{
      server_id: "server-id",
      directory: "/tmp/server",
      java_bin: "java",
      ram_min_mb: 1024,
      ram_max_mb: 2048,
      rcon_port: 25_575,
      rcon_password: "secret"
    }

    assert spec.log_poll_ms == 500
    assert spec.metrics_interval_ms == 10_000
  end

  describe "java_args/1" do
    setup do
      %{
        spec: %Spec{
          server_id: "server-id",
          directory: "/tmp/server",
          java_bin: "java",
          ram_min_mb: 1024,
          ram_max_mb: 2048,
          rcon_port: 25_575,
          rcon_password: "secret",
          jvm_args: "-XX:+UseG1GC"
        }
      }
    end

    test "runs server.jar by default", %{spec: spec} do
      assert Spec.java_args(spec) ==
               ["-Xms1024M", "-Xmx2048M", "-XX:+UseG1GC", "-jar", "server.jar", "nogui"]

      assert Spec.launch_file(spec) == "server.jar"
    end

    test "passes an args file with @", %{spec: spec} do
      args_file = "libraries/net/neoforged/neoforge/21.1.268/unix_args.txt"
      spec = %{spec | launch: {:args_file, args_file}}

      assert Spec.java_args(spec) ==
               ["-Xms1024M", "-Xmx2048M", "-XX:+UseG1GC", "@" <> args_file, "nogui"]

      assert Spec.launch_file(spec) == args_file
    end
  end
end
