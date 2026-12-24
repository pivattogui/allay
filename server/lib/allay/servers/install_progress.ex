defmodule Allay.Servers.InstallProgress do
  @moduledoc """
  The latest progress of each running modpack install, so a client that
  opens a server mid-install sees where it stands, published on the server's
  event topic as `:install` events. The final state is not kept: the server
  row says whether the install ended ready or failed.
  """

  use Agent

  alias Allay.Runtime.Event

  @type progress :: %{
          required(:state) => :installing | :ready | :failed,
          optional(:phase) => atom(),
          optional(:message) => String.t(),
          optional(:done) => non_neg_integer(),
          optional(:total) => non_neg_integer(),
          optional(:error) => String.t()
        }

  def start_link(_opts), do: Agent.start_link(fn -> %{} end, name: __MODULE__)

  @spec get(String.t()) :: progress() | nil
  def get(server_id), do: Agent.get(__MODULE__, &Map.get(&1, server_id))

  @spec report(String.t(), progress()) :: :ok
  def report(server_id, %{state: :installing} = progress) do
    Agent.update(__MODULE__, &Map.put(&1, server_id, progress))
    Event.broadcast(server_id, :install, progress)
    :ok
  end

  def report(server_id, final) do
    Agent.update(__MODULE__, &Map.delete(&1, server_id))
    Event.broadcast(server_id, :install, final)
    :ok
  end
end
