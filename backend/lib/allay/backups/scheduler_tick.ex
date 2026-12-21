defmodule Allay.Backups.SchedulerTick do
  @moduledoc """
  Per-minute Oban worker enqueued by Oban.Plugins.Cron. Reads enabled backup
  configs from the DB and enqueues `Allay.Backups.BackupWorker` for each server
  that is due (per `due?/3`) AND has had players (per `active?/2`). Stateless:
  the schedule lives in the DB and is re-read every minute, so config edits
  apply without re-registration and deleted servers simply stop matching.

  Player activity is resolved through a configurable seam
  (`:player_activity_fun`, default `&Allay.Runtime.player_activity/1`) so tests
  can inject per-server activity without live JVMs. The current minute is taken
  from `args["now"]` when present (test time seam), otherwise
  `DateTime.utc_now/0`.
  """

  use Oban.Worker, queue: :backups

  import Ecto.Query

  alias Allay.Backups.Backup
  alias Allay.Backups.BackupConfig
  alias Allay.Backups.BackupWorker
  alias Allay.Repo

  # Ticks land a few seconds apart from the previous backup's insert; without
  # slack a 60-minute interval would slip to 61 minutes every cycle.
  @due_slack_seconds 30

  @impl Oban.Worker
  def perform(%Oban.Job{args: args}) do
    now = parse_now(args)
    player_activity = player_activity_fun()
    configs = BackupConfig |> where([c], c.enabled == true) |> Repo.all()
    last_backups = last_scheduled_backup_times(Enum.map(configs, & &1.server_id))

    configs
    |> Enum.filter(fn config ->
      last_backup_at = Map.get(last_backups, config.server_id)

      due?(config.interval_minutes, last_backup_at, now) and
        active?(player_activity.(config.server_id), last_backup_at)
    end)
    |> Enum.each(fn config ->
      %{server_id: config.server_id, type: "scheduled"}
      |> BackupWorker.new()
      |> Oban.insert()
    end)

    :ok
  end

  @doc """
  Whether `interval` minutes elapsed since the last scheduled backup. Elapsed
  time, not wall-clock alignment: a 45-minute interval fires every 45 minutes
  and a 90-minute interval every 90. No previous backup means due now.
  """
  @spec due?(integer(), DateTime.t() | nil, DateTime.t()) :: boolean()
  def due?(interval, _last_backup_at, _now) when interval <= 0, do: false
  def due?(_interval, nil, _now), do: true

  def due?(interval, %DateTime{} = last_backup_at, %DateTime{} = now) do
    DateTime.diff(now, last_backup_at) >= interval * 60 - @due_slack_seconds
  end

  @doc """
  Whether the world may have changed since the last scheduled backup: a player
  is online now, or one was seen online after that backup. An idle server is
  not archived again and again.
  """
  @spec active?(
          %{online: non_neg_integer(), last_seen_at: DateTime.t() | nil},
          DateTime.t() | nil
        ) ::
          boolean()
  def active?(%{online: online}, _last_backup_at) when online > 0, do: true
  def active?(%{last_seen_at: nil}, _last_backup_at), do: false
  def active?(%{last_seen_at: _seen_at}, nil), do: true

  def active?(%{last_seen_at: seen_at}, last_backup_at),
    do: DateTime.compare(seen_at, last_backup_at) == :gt

  defp last_scheduled_backup_times(server_ids) do
    from(b in Backup,
      where: b.server_id in ^server_ids and b.type == "scheduled" and b.status != "failed",
      group_by: b.server_id,
      select: {b.server_id, max(b.inserted_at)}
    )
    |> Repo.all()
    |> Map.new()
  end

  defp parse_now(%{"now" => iso}) when is_binary(iso) do
    {:ok, dt, _} = DateTime.from_iso8601(iso)
    dt
  end

  defp parse_now(_), do: DateTime.utc_now()

  defp player_activity_fun do
    Application.get_env(:allay, :player_activity_fun, &Allay.Runtime.player_activity/1)
  end
end
