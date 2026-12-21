defmodule Allay.Minecraft.JarCache do
  @moduledoc """
  Content cache for server JARs at `{data_dir}/jars/{type}/{version}.jar`,
  revalidated against the expected checksum on every fetch.
  Downloads land in a temp file and are renamed in only after the checksum
  (`{:sha1, hex}` or `{:sha256, hex}`, when provided) matches — a corrupted
  or interrupted download never becomes a cache hit.
  """

  alias Allay.Minecraft.UserAgent

  # The cache key is type+version, but a version can get new builds (Paper
  # ships fixes per build). A cached JAR is reused only while it still matches
  # the checksum the API currently publishes; otherwise it is replaced.
  def fetch(type, version, %{url: url, checksum: checksum}, opts \\ []) do
    path = jar_path(type, version, opts)

    if File.exists?(path) and verify_checksum(File.read!(path), checksum) == :ok do
      {:ok, path}
    else
      download(url, checksum, path)
    end
  end

  def local_path(type, version, opts \\ []) do
    path = jar_path(type, version, opts)
    if File.exists?(path), do: path, else: nil
  end

  defp jar_path(type, version, opts) do
    data_dir = Keyword.get(opts, :data_dir) || Application.fetch_env!(:allay, :data_dir)
    Path.join([data_dir, "jars", to_string(type), "#{version}.jar"])
  end

  defp download(url, checksum, path) do
    File.mkdir_p!(Path.dirname(path))
    temp_path = path <> ".part"
    options = Application.get_env(:allay, :minecraft_req_options, [])

    request =
      Req.new(url: url, headers: [{"user-agent", UserAgent.value()}]) |> Req.merge(options)

    with {:ok, %{status: 200, body: body}} <- Req.get(request),
         :ok <- verify_checksum(body, checksum) do
      File.write!(temp_path, body)
      File.rename!(temp_path, path)
      {:ok, path}
    else
      {:ok, %{status: status}} ->
        {:error, "Failed to download JAR: status #{status}"}

      {:error, %{__exception__: true} = e} ->
        {:error, "Failed to download JAR: #{Exception.message(e)}"}

      {:error, message} when is_binary(message) ->
        {:error, message}
    end
  end

  defp verify_checksum(_body, nil), do: :ok

  defp verify_checksum(body, {algorithm, expected}) when algorithm in [:sha1, :sha256] do
    actual = :crypto.hash(crypto_algorithm(algorithm), body) |> Base.encode16(case: :lower)

    if actual == String.downcase(expected) do
      :ok
    else
      {:error, "JAR #{algorithm} mismatch: expected #{expected}, got #{actual}"}
    end
  end

  defp crypto_algorithm(:sha1), do: :sha
  defp crypto_algorithm(:sha256), do: :sha256
end
