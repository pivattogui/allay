defmodule Allay.Backups.SchedulerTickTest do
  use Allay.DataCase, async: false
  use Oban.Testing, repo: Allay.Repo

  import Allay.ServersFixtures

  alias Allay.Backups.Backup
  alias Allay.Backups.BackupConfig
  alias Allay.Backups.BackupWorker
  alias Allay.Backups.SchedulerTick
  alias Allay.Repo

  @now ~U[2026-06-12 10:00:00Z]

  describe "due?/3" do
    test "no previous scheduled backup is due" do
      assert SchedulerTick.due?(60, nil, @now)
    end

    test "uses elapsed time, not clock alignment" do
      assert SchedulerTick.due?(45, DateTime.add(@now, -45, :minute), @now)
      refute SchedulerTick.due?(45, DateTime.add(@now, -30, :minute), @now)
      assert SchedulerTick.due?(90, DateTime.add(@now, -90, :minute), @now)
      refute SchedulerTick.due?(90, DateTime.add(@now, -60, :minute), @now)
    end

    test "tolerates tick jitter of a few seconds" do
      assert SchedulerTick.due?(60, DateTime.add(@now, -(60 * 60 - 5), :second), @now)
    end

    test "non-positive intervals are never due" do
      refute SchedulerTick.due?(0, nil, @now)
      refute SchedulerTick.due?(-5, nil, @now)
    end
  end

  describe "active?/2" do
    test "players online now" do
      assert SchedulerTick.active?(%{online: 2, last_seen_at: nil}, @now)
    end

    test "a player seen after the last scheduled backup" do
      last_backup_at = DateTime.add(@now, -60, :minute)
      seen_at = DateTime.add(@now, -10, :minute)
      assert SchedulerTick.active?(%{online: 0, last_seen_at: seen_at}, last_backup_at)
    end

    test "idle since the last scheduled backup" do
      last_backup_at = DateTime.add(@now, -10, :minute)
      seen_at = DateTime.add(@now, -60, :minute)
      refute SchedulerTick.active?(%{online: 0, last_seen_at: seen_at}, last_backup_at)
    end

    test "never had players" do
      refute SchedulerTick.active?(%{online: 0, last_seen_at: nil}, nil)
    end

    test "seen once and never backed up" do
      assert SchedulerTick.active?(%{online: 0, last_seen_at: @now}, nil)
    end
  end

  # Seeds an enabled backup config row for a server with the given interval.
  defp config_fixture(server_id, interval) do
    %BackupConfig{}
    |> Ecto.Changeset.cast(
      %{
        server_id: server_id,
        enabled: true,
        interval_minutes: interval,
        max_backups: 10,
        include_logs: false
      },
      [:server_id, :enabled, :interval_minutes, :max_backups, :include_logs]
    )
    |> Repo.insert!()
  end

  defp scheduled_backup_fixture(server_id, inserted_at, status \\ "completed") do
    Repo.insert!(%Backup{
      server_id: server_id,
      filename: "#{server_id}_#{System.unique_integer([:positive])}.tar.gz",
      type: "scheduled",
      status: status,
      inserted_at: inserted_at
    })
  end

  describe "perform/1" do
    setup do
      active = server_fixture()
      idle = server_fixture()
      recently_backed_up = server_fixture()
      left_after_backup = server_fixture()

      for server <- [active, idle, recently_backed_up, left_after_backup] do
        config_fixture(server.id, 60)
      end

      scheduled_backup_fixture(recently_backed_up.id, DateTime.add(@now, -20, :minute))
      scheduled_backup_fixture(left_after_backup.id, DateTime.add(@now, -2, :hour))

      activity = %{
        active.id => %{online: 3, last_seen_at: @now},
        idle.id => %{online: 0, last_seen_at: nil},
        recently_backed_up.id => %{online: 5, last_seen_at: @now},
        left_after_backup.id => %{online: 0, last_seen_at: DateTime.add(@now, -30, :minute)}
      }

      previous = Application.get_env(:allay, :player_activity_fun)
      Application.put_env(:allay, :player_activity_fun, &Map.fetch!(activity, &1))
      on_exit(fn -> restore_env(:player_activity_fun, previous) end)

      assert :ok = perform_job(SchedulerTick, %{"now" => DateTime.to_iso8601(@now)})

      %{
        active: active,
        idle: idle,
        recently_backed_up: recently_backed_up,
        left_after_backup: left_after_backup
      }
    end

    test "enqueues for a due server with players online", ctx do
      assert_enqueued(
        worker: BackupWorker,
        args: %{"server_id" => ctx.active.id, "type" => "scheduled"}
      )
    end

    test "enqueues when players left after the last scheduled backup", ctx do
      assert_enqueued(worker: BackupWorker, args: %{"server_id" => ctx.left_after_backup.id})
    end

    test "skips a server that never had players", ctx do
      refute_enqueued(worker: BackupWorker, args: %{"server_id" => ctx.idle.id})
    end

    test "skips a server whose interval has not elapsed", ctx do
      refute_enqueued(worker: BackupWorker, args: %{"server_id" => ctx.recently_backed_up.id})
    end
  end

  defp restore_env(key, nil), do: Application.delete_env(:allay, key)
  defp restore_env(key, value), do: Application.put_env(:allay, key, value)
end
