defmodule Allay.Minecraft.Download do
  @moduledoc """
  Downloads a file that only lands at its destination once its content
  matches the published digest. The body streams into a `.part` sibling, is
  hashed and renamed into place; a failed or mismatched download leaves
  nothing behind.
  """

  alias Allay.FileDigest
  alias Allay.Minecraft.UserAgent

  @spec fetch_verified(String.t(), Path.t(), {FileDigest.algorithm(), String.t()}) ::
          :ok | {:error, String.t()}
  def fetch_verified(url, destination, {algorithm, expected}) do
    partial = destination <> ".part"

    result =
      with :ok <- File.mkdir_p(Path.dirname(destination)),
           :ok <- stream_to(url, partial),
           :ok <- verify(partial, algorithm, expected) do
        File.rename(partial, destination)
      end

    case result do
      :ok ->
        :ok

      {:error, reason} ->
        File.rm(partial)
        {:error, error_message(reason, url)}
    end
  end

  defp stream_to(url, path) do
    # A body that is a zip (a jar or a .mrpack) must reach the disk as bytes,
    # not as a list of decoded entries.
    request =
      Req.new(
        url: url,
        headers: [{"user-agent", UserAgent.value()}],
        decode_body: false,
        into: File.stream!(path)
      )
      |> Req.merge(Application.get_env(:allay, :minecraft_req_options, []))

    case Req.get(request) do
      {:ok, %{status: 200}} -> :ok
      {:ok, %{status: status}} -> {:error, {:status, status}}
      {:error, exception} -> {:error, {:transport, exception}}
    end
  end

  defp verify(path, algorithm, expected) do
    actual = FileDigest.hex(path, algorithm)

    if actual == String.downcase(expected),
      do: :ok,
      else: {:error, {:digest_mismatch, algorithm}}
  end

  defp error_message({:status, status}, url),
    do: "Download of #{url} failed with status #{status}"

  defp error_message({:transport, exception}, url),
    do: "Download of #{url} failed: #{Exception.message(exception)}"

  defp error_message({:digest_mismatch, algorithm}, url),
    do: "Downloaded file from #{url} does not match its published #{algorithm}"

  defp error_message(posix, url) when is_atom(posix),
    do: "Could not save #{url}: #{:file.format_error(posix)}"
end
