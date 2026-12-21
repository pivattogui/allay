defmodule AllayWeb.EndpointConfig do
  @moduledoc "Derives Endpoint settings that depend on the deployment."

  @secret_key_base_bytes 64

  @doc """
  Returns `{host, check_origin}` for the optional `ALLAY_ORIGIN`.

  Without an origin, sockets accept browsers whose origin matches the request's
  own scheme, host and port, so direct LAN access needs no configuration. A
  TLS-terminating proxy changes the scheme Phoenix sees, so deployments behind
  one must set the public origin explicitly.

      iex> AllayWeb.EndpointConfig.origin(nil)
      {"localhost", :conn}

      iex> AllayWeb.EndpointConfig.origin("https://allay.example")
      {"allay.example", ["https://allay.example"]}

  A scheme-less value has no `URI.host`, so the whole string is treated as the
  host.
  """
  def origin(nil), do: {"localhost", :conn}
  def origin(""), do: {"localhost", :conn}

  def origin(public_origin) when is_binary(public_origin) do
    uri = URI.parse(public_origin)
    {uri.host || public_origin, [public_origin]}
  end

  @doc """
  Reads the signing secret stored at `path`, creating it on first boot.

  A persisted secret keeps sessions and download tickets valid across
  restarts without asking self-hosters to generate one.
  """
  def load_or_create_secret_key_base!(path) do
    case File.read(path) do
      {:ok, secret} when byte_size(secret) >= @secret_key_base_bytes ->
        secret

      _missing_or_invalid ->
        secret = @secret_key_base_bytes |> :crypto.strong_rand_bytes() |> Base.encode64()
        File.mkdir_p!(Path.dirname(path))
        # Restrict permissions before the secret is written to the file.
        File.touch!(path)
        File.chmod!(path, 0o600)
        File.write!(path, secret)
        secret
    end
  end
end
