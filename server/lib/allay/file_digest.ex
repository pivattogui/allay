defmodule Allay.FileDigest do
  @moduledoc """
  Hex digests of files on disk, computed in chunks so a large file is never
  held in memory whole.
  """

  @chunk_bytes 1_048_576

  @type algorithm :: :sha1 | :sha512

  @spec hex(Path.t(), algorithm()) :: String.t()
  def hex(path, algorithm) do
    path
    |> File.stream!(@chunk_bytes)
    |> Enum.reduce(:crypto.hash_init(crypto_algorithm(algorithm)), &:crypto.hash_update(&2, &1))
    |> :crypto.hash_final()
    |> Base.encode16(case: :lower)
  end

  defp crypto_algorithm(:sha1), do: :sha
  defp crypto_algorithm(:sha512), do: :sha512
end
