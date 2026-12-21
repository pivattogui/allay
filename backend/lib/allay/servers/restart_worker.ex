defmodule Allay.Servers.RestartWorker do
  @moduledoc """
  Oban worker that performs one scheduled restart. Enqueued by
  `Allay.Servers.RestartTick`, dedupe-guarded per server.

  `max_attempts: 1`: a scheduled restart must never retry-loop. A server gone
  → `{:cancel, :server_deleted}`; a server that isn't running → `:ok` (skip,
  legacy parity — only running servers are restarted); otherwise stop, wait for
  the runtime to reach a terminal state, re-fetch the row, and start under the
  system scope. A failed start returns an error but, with no retries, simply
  stops there (legacy logged and moved on).

  The stop/wait/start sequence lives in `Allay.Servers.restart_server/3`.
  """

  use Oban.Worker, queue: :restarts, unique: [period: 55, keys: [:server_id]], max_attempts: 1

  require Logger

  alias Allay.Accounts.Scope
  alias Allay.Runtime
  alias Allay.Servers
  alias Allay.Servers.OperationLock

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"server_id" => server_id}}) do
    OperationLock.run(server_id, :lifecycle, fn -> perform_locked(server_id) end)
  end

  defp perform_locked(server_id) do
    scope = Scope.system()

    case Servers.get_server(scope, server_id) do
      {:error, :not_found} ->
        {:cancel, :server_deleted}

      {:ok, _server} ->
        if Runtime.status(server_id).state == :running do
          restart(scope, server_id)
        else
          :ok
        end
    end
  end

  defp restart(scope, server_id) do
    case Servers.restart_server(scope, server_id, start_opts()) do
      {:ok, _status} ->
        :ok

      {:error, :stop_timeout} ->
        Logger.error(
          "RestartWorker: server #{server_id} did not stop within the deadline; not restarting"
        )

        {:error, :stop_timeout}

      {:error, reason} ->
        {:error, inspect(reason)}
    end
  end

  # Same seam the lifecycle controller uses: `[]` in production, test overrides
  # (FakeRcon, compressed timeouts) injected via app env.
  defp start_opts, do: Application.get_env(:allay, :lifecycle_start_opts, [])
end
