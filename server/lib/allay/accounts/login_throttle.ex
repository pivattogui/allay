defmodule Allay.Accounts.LoginThrottle do
  @moduledoc """
  Node-local brute-force guard for login and setup, keyed by client IP.

  Each failed attempt is counted in a fixed window; once `max_failures` is
  reached inside the window, further attempts are refused until it expires.
  A successful login clears the counter, so legitimate users are never
  penalised for an earlier typo. The check runs before password hashing, which
  also keeps bcrypt from being used as a CPU-exhaustion vector.

  Limits come from `config :allay, #{inspect(__MODULE__)}` (`:max_failures`,
  `:window_ms`) and are read on every call so tests can tune them.
  """

  use GenServer

  @table :allay_login_throttle
  @default_max_failures 10
  @default_window_ms 15 * 60 * 1000
  @sweep_interval_ms 5 * 60 * 1000

  def start_link(opts), do: GenServer.start_link(__MODULE__, opts, name: __MODULE__)

  @doc "`:ok`, or `{:error, {:throttled, retry_after_seconds}}` while blocked."
  @spec check(term()) :: :ok | {:error, {:throttled, pos_integer()}}
  def check(key) do
    now = now_ms()

    case :ets.lookup(@table, key) do
      [{^key, failures, window_started_at}] ->
        window_ends_at = window_started_at + window_ms()

        if failures >= max_failures() and now < window_ends_at,
          do: {:error, {:throttled, div(window_ends_at - now + 999, 1000)}},
          else: :ok

      [] ->
        :ok
    end
  end

  @spec record_failure(term()) :: :ok
  def record_failure(key) do
    now = now_ms()
    window = window_ms()

    entry =
      case :ets.lookup(@table, key) do
        [{^key, failures, started_at}] when now < started_at + window ->
          {key, failures + 1, started_at}

        _expired_or_missing ->
          {key, 1, now}
      end

    :ets.insert(@table, entry)
    :ok
  end

  @spec reset(term()) :: :ok
  def reset(key) do
    :ets.delete(@table, key)
    :ok
  end

  @impl true
  def init(_opts) do
    :ets.new(@table, [:named_table, :public, :set, write_concurrency: true])
    schedule_sweep()
    {:ok, nil}
  end

  @impl true
  def handle_info(:sweep, state) do
    expired_before = now_ms() - window_ms()
    :ets.select_delete(@table, [{{:_, :_, :"$1"}, [{:<, :"$1", expired_before}], [true]}])
    schedule_sweep()
    {:noreply, state}
  end

  defp schedule_sweep, do: Process.send_after(self(), :sweep, @sweep_interval_ms)

  defp now_ms, do: System.monotonic_time(:millisecond)

  defp max_failures, do: config(:max_failures, @default_max_failures)
  defp window_ms, do: config(:window_ms, @default_window_ms)

  defp config(key, default) do
    :allay |> Application.get_env(__MODULE__, []) |> Keyword.get(key, default)
  end
end
