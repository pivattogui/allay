defmodule AllayWeb.ClientIp do
  @moduledoc """
  The client address used to key per-client limits.

  Behind the bundled Nginx every request arrives from the proxy container, so
  the proxy's `X-Real-IP` is used instead — but only when
  `ALLAY_TRUST_PROXY_HEADERS` is enabled. Trusting it on a backend reachable
  directly would let a client pick its own address and dodge the limit.
  """

  @spec from_conn(Plug.Conn.t()) :: String.t()
  def from_conn(conn) do
    with true <- Application.get_env(:allay, :trust_proxy_headers, false),
         [forwarded | _] <- Plug.Conn.get_req_header(conn, "x-real-ip"),
         {:ok, address} <-
           forwarded |> String.trim() |> String.to_charlist() |> :inet.parse_address() do
      :inet.ntoa(address) |> to_string()
    else
      _ -> conn.remote_ip |> :inet.ntoa() |> to_string()
    end
  end
end
