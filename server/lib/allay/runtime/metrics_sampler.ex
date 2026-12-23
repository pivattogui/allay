defmodule Allay.Runtime.MetricsSampler do
  @moduledoc """
  CPU/RAM from `/proc` plus player counting from the log stream.

  The release image is the supported runtime, so usage is read from Linux
  `/proc` only. Elsewhere (a macOS dev host) CPU/RAM stay empty while player
  tracking, which the idle-backup rule depends on, keeps working.

  Join/leave matching requires the message to be exactly
  `Name joined|left the game` — the legacy substring match counted
  chat messages quoting the phrase.
  """

  use GenServer

  alias Allay.Runtime.{Event, PlayerActivity}

  @default_player_max 20
  # The first CPU reading needs a baseline; a short window keeps the console
  # from waiting a full interval for its first numbers.
  @first_window_ms 1_000
  # /proc reports CPU time in clock ticks; USER_HZ is 100 on amd64 and arm64.
  @user_hz 100

  @join_leave ~r/^\S+ (?<verb>joined|left) the game$/
  @list_output ~r/There are (?<count>\d+) of a max of (?<max>\d+) players online/
  @max_players ~r/max-players[=:]?\s*(?<max>\d+)/i

  def start_link(opts) do
    case Keyword.get(opts, :name) do
      nil -> GenServer.start_link(__MODULE__, opts)
      name -> GenServer.start_link(__MODULE__, opts, name: name)
    end
  end

  @doc "Returns the current player count tracked by this sampler."
  @spec current_players(GenServer.server()) :: non_neg_integer()
  def current_players(server), do: GenServer.call(server, :current_players)

  @doc "Returns the latest metrics payload, or nil before the first sample."
  @spec current_metrics(GenServer.server()) :: map() | nil
  def current_metrics(server), do: GenServer.call(server, :current_metrics)

  @impl true
  def init(opts) do
    server_id = Keyword.fetch!(opts, :server_id)
    Phoenix.PubSub.subscribe(Allay.PubSub, Event.topic(server_id))

    state = %{
      server_id: server_id,
      os_pid: Keyword.fetch!(opts, :os_pid),
      ram_max_mb: Keyword.fetch!(opts, :ram_max_mb),
      interval_ms: Keyword.get(opts, :interval_ms, 10_000),
      cores: Keyword.get(opts, :cores, System.schedulers_online()),
      usage_fun: Keyword.get(opts, :usage_fun, &read_proc_usage/1),
      cpu_baseline: nil,
      player_count: 0,
      player_max: Keyword.get(opts, :player_max) || @default_player_max,
      last_sample: nil
    }

    send(self(), :sample)
    {:ok, state}
  end

  @impl true
  def handle_call(:current_players, _from, state) do
    {:reply, state.player_count, state}
  end

  def handle_call(:current_metrics, _from, %{last_sample: nil} = state), do: {:reply, nil, state}
  def handle_call(:current_metrics, _from, state), do: {:reply, metrics_payload(state), state}

  @impl true
  def handle_info(:sample, state) do
    {state, next_ms} =
      case state.usage_fun.(state.os_pid) do
        {:ok, usage} -> sample(state, usage, System.monotonic_time(:millisecond))
        {:error, _} -> {state, state.interval_ms}
      end

    Process.send_after(self(), :sample, next_ms)
    {:noreply, state}
  end

  def handle_info(%Event{type: :log, data: %{message: message}}, state) do
    {:noreply, track_players(state, message)}
  end

  def handle_info(%Event{}, state), do: {:noreply, state}

  defp sample(%{cpu_baseline: nil} = state, %{cpu_ticks: ticks}, now_ms) do
    {%{state | cpu_baseline: {ticks, now_ms}}, min(@first_window_ms, state.interval_ms)}
  end

  defp sample(state, %{rss_kb: rss_kb, cpu_ticks: ticks}, now_ms) do
    {last_ticks, last_ms} = state.cpu_baseline
    cpu_ms = (ticks - last_ticks) * 1000 / @user_hz
    elapsed_ms = max(now_ms - last_ms, 1)

    # Share of the whole machine: one busy core on a 4-core host reads 25%.
    sample = %{
      ram_used_mb: round(rss_kb / 1024),
      cpu_percent: Float.round(cpu_ms / elapsed_ms * 100 / state.cores, 1)
    }

    {broadcast(%{state | cpu_baseline: {ticks, now_ms}, last_sample: sample}), state.interval_ms}
  end

  defp track_players(state, message) do
    cond do
      captures = Regex.named_captures(@join_leave, message) ->
        delta = if captures["verb"] == "joined", do: 1, else: -1
        # A leave also proves a player was online until now.
        record_activity(state.server_id)
        state = %{state | player_count: max(state.player_count + delta, 0)}
        broadcast_if_sampled(state)

      captures = Regex.named_captures(@list_output, message) ->
        state = %{
          state
          | player_count: String.to_integer(captures["count"]),
            player_max: String.to_integer(captures["max"])
        }

        if state.player_count > 0, do: record_activity(state.server_id)
        broadcast_if_sampled(state)

      captures = Regex.named_captures(@max_players, message) ->
        %{state | player_max: String.to_integer(captures["max"])}

      true ->
        state
    end
  end

  defp record_activity(server_id), do: PlayerActivity.record(server_id, DateTime.utc_now())

  defp broadcast_if_sampled(%{last_sample: nil} = state), do: state
  defp broadcast_if_sampled(state), do: broadcast(state)

  defp broadcast(state) do
    Event.broadcast(state.server_id, :metrics, metrics_payload(state))
    state
  end

  # The timestamp marks when the payload is read, not when /proc was last read: a
  # player join rebroadcasts the previous CPU/RAM sample with a fresh count.
  defp metrics_payload(state) do
    %{
      timestamp: DateTime.utc_now(),
      ram_used_mb: state.last_sample.ram_used_mb,
      ram_max_mb: state.ram_max_mb,
      cpu_percent: state.last_sample.cpu_percent,
      player_count: state.player_count,
      player_max: state.player_max
    }
  end

  defp read_proc_usage(os_pid) do
    with {:ok, stat} <- File.read("/proc/#{os_pid}/stat"),
         {:ok, status} <- File.read("/proc/#{os_pid}/status"),
         [_, rss_kb] <- Regex.run(~r/^VmRSS:\s+(\d+) kB/m, status) do
      # Field 2 is the command name in parentheses and may contain spaces, so
      # count from the last ")": utime and stime are fields 14 and 15.
      [utime, stime] =
        stat |> String.split(")") |> List.last() |> String.split() |> Enum.slice(11, 2)

      {:ok,
       %{
         rss_kb: String.to_integer(rss_kb),
         cpu_ticks: String.to_integer(utime) + String.to_integer(stime)
       }}
    else
      _ -> {:error, :unavailable}
    end
  end
end
