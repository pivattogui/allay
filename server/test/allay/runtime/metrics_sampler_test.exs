defmodule Allay.Runtime.MetricsSamplerTest do
  use ExUnit.Case, async: true

  alias Allay.Runtime.{Event, MetricsSampler, PlayerActivity}

  setup do
    server_id = "srv-#{System.unique_integer([:positive])}"
    Phoenix.PubSub.subscribe(Allay.PubSub, Event.topic(server_id))
    %{server_id: server_id}
  end

  defp start_sampler!(server_id, opts \\ []) do
    defaults = [
      server_id: server_id,
      os_pid: 4242,
      ram_max_mb: 4096,
      interval_ms: 50,
      cores: 1,
      name: nil,
      usage_fun: fn 4242 -> {:ok, %{rss_kb: 1_048_576, cpu_ticks: 500}} end
    ]

    start_supervised!({MetricsSampler, Keyword.merge(defaults, opts)})
  end

  test "samples immediately and on the interval", %{server_id: id} do
    start_sampler!(id)

    assert_receive %Event{server_id: ^id, type: :metrics, data: data}, 2_000
    assert data.ram_used_mb == 1024
    assert data.ram_max_mb == 4096
    assert data.cpu_percent == 0.0
    assert data.player_count == 0
    assert data.player_max == 20
    assert %DateTime{} = data.timestamp

    assert_receive %Event{type: :metrics}, 2_000
  end

  test "current_metrics returns the latest sample with the live player count", %{server_id: id} do
    pid = start_sampler!(id, interval_ms: 60_000)
    assert_receive %Event{type: :metrics}, 2_000

    Event.broadcast(id, :log, log_line("Steve joined the game"))
    assert_receive %Event{type: :metrics, data: %{player_count: 1}}, 2_000

    assert %{ram_used_mb: 1024, cpu_percent: +0.0, player_count: 1, player_max: 20} =
             MetricsSampler.current_metrics(pid)
  end

  test "current_metrics is nil until usage is read", %{server_id: id} do
    pid = start_sampler!(id, usage_fun: fn _ -> {:error, :unavailable} end)

    assert MetricsSampler.current_metrics(pid) == nil
  end

  test "join/leave log events adjust the count and broadcast immediately", %{server_id: id} do
    start_sampler!(id, interval_ms: 60_000)
    assert_receive %Event{type: :metrics, data: %{player_count: 0}}, 2_000

    Event.broadcast(id, :log, log_line("Steve joined the game"))
    assert_receive %Event{type: :metrics, data: %{player_count: 1}}, 2_000

    Event.broadcast(id, :log, log_line("Steve left the game"))
    assert_receive %Event{type: :metrics, data: %{player_count: 0}}, 2_000

    Event.broadcast(id, :log, log_line("Alex left the game"))
    assert_receive %Event{type: :metrics, data: %{player_count: 0}}, 2_000
  end

  test "chat lines merely containing the phrases do not count", %{server_id: id} do
    start_sampler!(id, interval_ms: 60_000)
    assert_receive %Event{type: :metrics}, 2_000

    Event.broadcast(id, :log, log_line("<Steve> haha Alex joined the game lol"))
    refute_receive %Event{type: :metrics, data: %{player_count: 1}}, 200
  end

  test "list output sets both count and max", %{server_id: id} do
    start_sampler!(id, interval_ms: 60_000)
    assert_receive %Event{type: :metrics}, 2_000

    Event.broadcast(id, :log, log_line("There are 3 of a max of 50 players online: a, b, c"))
    assert_receive %Event{type: :metrics, data: %{player_count: 3, player_max: 50}}, 2_000
  end

  test "max-players config line updates player_max without an immediate broadcast", %{
    server_id: id
  } do
    start_sampler!(id, interval_ms: 60_000)
    assert_receive %Event{type: :metrics, data: %{player_max: 20}}, 2_000

    Event.broadcast(id, :log, log_line("max-players=50"))
    # max-players only updates state; it does not broadcast on its own (unlike
    # list/join/leave). The new max surfaces on the next list output.
    refute_receive %Event{type: :metrics}, 200

    Event.broadcast(id, :log, log_line("There are 1 of a max of 50 players online: a"))
    assert_receive %Event{type: :metrics, data: %{player_max: 50}}, 2_000
  end

  test "player_max is seeded from the start options", %{server_id: id} do
    start_sampler!(id, player_max: 64)
    assert_receive %Event{type: :metrics, data: %{player_max: 64}}, 2_000
  end

  test "joins and leaves record player activity", %{server_id: id} do
    start_sampler!(id, interval_ms: 60_000)
    assert_receive %Event{type: :metrics}, 2_000
    assert PlayerActivity.last_seen_at(id) == nil

    Event.broadcast(id, :log, log_line("Steve joined the game"))
    assert_receive %Event{type: :metrics, data: %{player_count: 1}}, 2_000
    assert %DateTime{} = PlayerActivity.last_seen_at(id)
  end

  test "tracks players when usage is unavailable", %{server_id: id} do
    pid = start_sampler!(id, usage_fun: fn _ -> {:error, :unavailable} end)

    Event.broadcast(id, :log, log_line("Steve joined the game"))

    assert MetricsSampler.current_players(pid) == 1
    assert %DateTime{} = PlayerActivity.last_seen_at(id)
    assert Process.alive?(pid)
  end

  test "reads the process usage from /proc where it exists", %{server_id: id} do
    os_pid = String.to_integer(System.pid())

    start_supervised!(
      {MetricsSampler,
       server_id: id, os_pid: os_pid, ram_max_mb: 4096, interval_ms: 50, cores: 1, name: nil}
    )

    if File.exists?("/proc/self/stat") do
      assert_receive %Event{type: :metrics, data: %{ram_used_mb: ram, cpu_percent: cpu}}, 2_000
      assert ram > 0
      assert cpu >= 0.0
    else
      refute_receive %Event{type: :metrics}, 300
    end
  end

  test "dead pid stops broadcasting", %{server_id: id} do
    start_sampler!(id, usage_fun: fn _ -> {:error, :unavailable} end)
    refute_receive %Event{type: :metrics}, 300
  end

  test "current_players/1 returns the live player count", %{server_id: id} do
    pid = start_sampler!(id, interval_ms: 60_000)
    assert_receive %Event{type: :metrics, data: %{player_count: 0}}, 2_000

    assert MetricsSampler.current_players(pid) == 0

    Event.broadcast(id, :log, log_line("Steve joined the game"))
    assert_receive %Event{type: :metrics, data: %{player_count: 1}}, 2_000

    assert MetricsSampler.current_players(pid) == 1
  end

  defp log_line(message) do
    %{timestamp: DateTime.utc_now(), level: :info, message: message}
  end
end
