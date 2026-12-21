defmodule Allay.HostMemoryTest do
  use ExUnit.Case, async: true

  alias Allay.HostMemory

  test "parses MemTotal from /proc/meminfo" do
    assert HostMemory.parse_meminfo_mb("MemTotal:       16384000 kB\nMemFree: 1 kB\n") == 16_000
  end

  test "parses a cgroup byte limit" do
    assert HostMemory.parse_limit_mb("4294967296\n") == 4096
  end

  test "treats unlimited cgroup values as absent" do
    assert HostMemory.parse_limit_mb("max\n") == nil
    assert HostMemory.parse_limit_mb("9223372036854771712\n") == nil
  end

  test "reports a positive total on this host" do
    assert is_integer(HostMemory.total_mb()) and HostMemory.total_mb() > 0
  end
end
