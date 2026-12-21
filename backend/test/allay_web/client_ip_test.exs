defmodule AllayWeb.ClientIpTest do
  use ExUnit.Case, async: false

  import Plug.Conn
  import Plug.Test

  alias AllayWeb.ClientIp

  setup do
    previous = Application.get_env(:allay, :trust_proxy_headers)
    on_exit(fn -> Application.put_env(:allay, :trust_proxy_headers, previous || false) end)
  end

  defp proxied_conn(real_ip) do
    :get
    |> conn("/")
    |> Map.put(:remote_ip, {172, 18, 0, 3})
    |> put_req_header("x-real-ip", real_ip)
  end

  test "ignores X-Real-IP unless proxy headers are trusted" do
    Application.put_env(:allay, :trust_proxy_headers, false)
    assert ClientIp.from_conn(proxied_conn("203.0.113.7")) == "172.18.0.3"
  end

  test "uses X-Real-IP when proxy headers are trusted" do
    Application.put_env(:allay, :trust_proxy_headers, true)
    assert ClientIp.from_conn(proxied_conn("203.0.113.7")) == "203.0.113.7"
  end

  test "falls back to the socket address for a malformed header" do
    Application.put_env(:allay, :trust_proxy_headers, true)
    assert ClientIp.from_conn(proxied_conn("not-an-ip")) == "172.18.0.3"
  end
end
