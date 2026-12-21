defmodule Allay.Runtime.PlayerActivity do
  @moduledoc """
  Node-local record of the last moment each server had a player online.

  `MetricsSampler` is restarted with every stop/start, so it cannot remember
  that players were online before a stop. The scheduled-backup rule needs that
  ("someone played since the last scheduled backup"), so the timestamp lives in
  an ETS table owned by this process instead. It is lost when the panel
  restarts, which at worst skips one scheduled backup of an idle server.
  """

  use GenServer

  @table :allay_player_activity

  def start_link(opts), do: GenServer.start_link(__MODULE__, opts, name: __MODULE__)

  @spec record(String.t(), DateTime.t()) :: :ok
  def record(server_id, %DateTime{} = at) do
    :ets.insert(@table, {server_id, at})
    :ok
  end

  @spec last_seen_at(String.t()) :: DateTime.t() | nil
  def last_seen_at(server_id) do
    case :ets.lookup(@table, server_id) do
      [{^server_id, at}] -> at
      [] -> nil
    end
  end

  @spec forget(String.t()) :: :ok
  def forget(server_id) do
    :ets.delete(@table, server_id)
    :ok
  end

  @impl true
  def init(_opts) do
    :ets.new(@table, [:named_table, :public, :set, read_concurrency: true])
    {:ok, nil}
  end
end
