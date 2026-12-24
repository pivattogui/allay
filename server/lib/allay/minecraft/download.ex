defmodule Allay.Minecraft.Download do
  @moduledoc """
  Downloads a file that only lands at its destination once its sha512
  matches the published one. The body streams into a `.part` sibling, is
  hashed and renamed into place; a failed or mismatched download leaves
  nothing behind.
  """

  alias Allay.FileDigest
  alias Allay.Minecraft.Request

  @spec fetch_verified(String.t(), Path.t(), String.t()) :: :ok | {:error, String.t()}
  def fetch_verified(url, destination, sha512) do
    partial = destination <> ".part"

    downloaded =
      with :ok <- File.mkdir_p(Path.dirname(destination)),
           :ok <- stream_to(url, partial),
           :ok <- verify(partial, sha512) do
        File.rename(partial, destination)
      end

    case downloaded do
      :ok ->
        :ok

      {:error, reason} ->
        File.rm(partial)
        {:error, error_message(reason, url)}
    end
  end

  # A body that is a zip (a jar or a .mrpack) must reach the disk as bytes,
  # not as a list of decoded entries.
  defp stream_to(url, path) do
    case Req.get(Request.new(url: url, decode_body: false, into: File.stream!(path))) do
      {:ok, %{status: 200}} -> :ok
      {:ok, %{status: status}} -> {:error, {:status, status}}
      {:error, exception} -> {:error, {:transport, exception}}
    end
  end

  defp verify(path, sha512) do
    if FileDigest.sha512(path) == String.downcase(sha512),
      do: :ok,
      else: {:error, :digest_mismatch}
  end

  defp error_message({:status, status}, url),
    do: "Download of #{url} failed with status #{status}"

  defp error_message({:transport, exception}, url),
    do: "Download of #{url} failed: #{Exception.message(exception)}"

  defp error_message(:digest_mismatch, url),
    do: "Downloaded file from #{url} does not match its published sha512"

  defp error_message(posix, url) when is_atom(posix),
    do: "Could not save #{url}: #{:file.format_error(posix)}"
end
