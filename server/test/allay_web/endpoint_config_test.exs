defmodule AllayWeb.EndpointConfigTest do
  use ExUnit.Case, async: true

  alias AllayWeb.EndpointConfig

  doctest EndpointConfig

  describe "origin/1" do
    test "unset origin checks sockets against the request itself" do
      assert EndpointConfig.origin(nil) == {"localhost", :conn}
      assert EndpointConfig.origin("") == {"localhost", :conn}
    end

    test "origin with a port keeps the port in the allowed origin only" do
      assert EndpointConfig.origin("http://10.0.0.5:8080") ==
               {"10.0.0.5", ["http://10.0.0.5:8080"]}
    end

    test "scheme-less value is treated as the host verbatim" do
      assert EndpointConfig.origin("allay.local") == {"allay.local", ["allay.local"]}
    end
  end

  describe "load_or_create_secret_key_base!/1" do
    setup do
      dir = Path.join(System.tmp_dir!(), "allay-secret-#{System.unique_integer([:positive])}")
      on_exit(fn -> File.rm_rf!(dir) end)
      %{path: Path.join(dir, "secret_key_base")}
    end

    test "creates a private secret on first call and reuses it afterwards", %{path: path} do
      secret = EndpointConfig.load_or_create_secret_key_base!(path)

      assert byte_size(secret) >= 64
      assert EndpointConfig.load_or_create_secret_key_base!(path) == secret
      assert File.stat!(path).mode |> Bitwise.band(0o777) == 0o600
    end

    test "replaces a secret too short for Phoenix", %{path: path} do
      File.mkdir_p!(Path.dirname(path))
      File.write!(path, "short")

      secret = EndpointConfig.load_or_create_secret_key_base!(path)

      assert byte_size(secret) >= 64
      assert File.read!(path) == secret
    end
  end
end
