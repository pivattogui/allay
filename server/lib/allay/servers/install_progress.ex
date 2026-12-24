defmodule Allay.Servers.InstallProgress do
  @moduledoc """
  The latest progress of each running modpack install, so a client that
  opens a server mid-install sees where it stands, published on the server's
  event topic as `:install` events.

  A pack can have hundreds of files, so updates arriving within 250 ms of the
  last published one are stored without being published; a new phase and the
  final state are always published. The final state is not kept: the server
  row says whether the install ended ready or failed.
  """

  use Agent

  alias Allay.Runtime.Event

  @min_publish_interval_ms 250

  @type progress :: %{
          required(:state) => :installing | :ready | :failed,
          optional(:phase) => atom(),
          optional(:message) => String.t(),
          optional(:done) => non_neg_integer() | nil,
          optional(:total) => non_neg_integer() | nil,
          optional(:error) => String.t()
        }

  def start_link(_opts), do: Agent.start_link(fn -> %{} end, name: __MODULE__)

  @spec get(String.t()) :: progress() | nil
  def get(server_id) do
    Agent.get(__MODULE__, fn installs ->
      case installs[server_id] do
        %{progress: progress} -> progress
        nil -> nil
      end
    end)
  end

  @spec report(String.t(), progress()) :: :ok
  def report(server_id, %{state: :installing} = progress) do
    now = System.monotonic_time(:millisecond)

    publish? =
      Agent.get_and_update(__MODULE__, fn installs ->
        previous = installs[server_id]
        publish? = publish?(previous, progress, now)
        published_at = if publish?, do: now, else: previous.published_at

        {publish?,
         Map.put(installs, server_id, %{progress: progress, published_at: published_at})}
      end)

    if publish?, do: Event.broadcast(server_id, :install, progress)
    :ok
  end

  def report(server_id, final) do
    Agent.update(__MODULE__, &Map.delete(&1, server_id))
    Event.broadcast(server_id, :install, final)
    :ok
  end

  defp publish?(nil, _progress, _now), do: true

  defp publish?(%{progress: previous, published_at: published_at}, progress, now) do
    previous.phase != progress.phase or now - published_at >= @min_publish_interval_ms
  end
end
