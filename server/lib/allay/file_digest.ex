defmodule Allay.FileDigest do
  @moduledoc """
  The sha512 of a file on disk, read in chunks so a large file is never held
  in memory whole. Modrinth identifies and verifies files by it.
  """

  @chunk_bytes 1_048_576

  @spec sha512(Path.t()) :: String.t()
  def sha512(path) do
    path
    |> File.stream!(@chunk_bytes)
    |> Enum.reduce(:crypto.hash_init(:sha512), &:crypto.hash_update(&2, &1))
    |> :crypto.hash_final()
    |> Base.encode16(case: :lower)
  end
end
