defmodule Allay.HostMemory do
  @moduledoc """
  Memory available to Allay's host, used to cap server RAM settings. Inside a
  container the cgroup limit (when set) is the real ceiling, not the physical
  RAM `/proc/meminfo` reports, so the smaller of the two wins. `os_mon` is
  intentionally not used: it starts extra processes for a single number.
  """

  import Bitwise

  @meminfo "/proc/meminfo"
  @cgroup_v2_limit "/sys/fs/cgroup/memory.max"
  @cgroup_v1_limit "/sys/fs/cgroup/memory/memory.limit_in_bytes"

  @doc "Total memory in MiB, or `nil` when it cannot be determined."
  @spec total_mb() :: pos_integer() | nil
  def total_mb do
    case :os.type() do
      {:unix, :linux} -> linux_total_mb()
      {:unix, :darwin} -> darwin_total_mb()
      _ -> nil
    end
  end

  defp linux_total_mb do
    physical = read_file(@meminfo, &parse_meminfo_mb/1)

    limit =
      read_file(@cgroup_v2_limit, &parse_limit_mb/1) ||
        read_file(@cgroup_v1_limit, &parse_limit_mb/1)

    [physical, limit] |> Enum.reject(&is_nil/1) |> Enum.min(fn -> nil end)
  end

  defp darwin_total_mb do
    case System.cmd("sysctl", ["-n", "hw.memsize"], stderr_to_stdout: true) do
      {output, 0} -> parse_limit_mb(output)
      _ -> nil
    end
  rescue
    ErlangError -> nil
  end

  defp read_file(path, parser) do
    case File.read(path) do
      {:ok, content} -> parser.(content)
      {:error, _} -> nil
    end
  end

  @doc false
  def parse_meminfo_mb(content) do
    case Regex.run(~r/^MemTotal:\s+(\d+)\s+kB/m, content) do
      [_, kb] -> div(String.to_integer(kb), 1024)
      nil -> nil
    end
  end

  # cgroup reports "max" (v2) or a huge sentinel (v1) when unlimited; both
  # must not shadow the physical total.
  @unlimited_threshold_bytes 1 <<< 60

  @doc false
  def parse_limit_mb(content) do
    case content |> String.trim() |> Integer.parse() do
      {bytes, ""} when bytes > 0 and bytes < @unlimited_threshold_bytes -> div(bytes, 1024 * 1024)
      _ -> nil
    end
  end
end
