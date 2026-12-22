defmodule Allay.Backups do
  @moduledoc """
  Context for server backups: create (tar.gz of the server directory),
  list, retention, restore, delete, and download support, plus the
  per-server backup config. All public functions take `%Allay.Accounts.Scope{}`
  first (Phoenix 1.8 convention).

  Archive mechanics: the row is inserted `pending`/0 bytes BEFORE tar runs
  (the UI polls in-flight backups), the root `server.jar` is always excluded
  and logs excluded unless `include_logs`, tar exit 0 or 1 is treated as
  success (1 = "file changed while reading", routine on a live server), and
  `save-on` is guaranteed by `try/after` even when the archive fails.
  """

  import Ecto.Query

  require Logger

  alias Allay.Accounts.Scope
  alias Allay.Backups.Backup
  alias Allay.Backups.BackupConfig
  alias Allay.Repo
  alias Allay.Runtime
  alias Allay.Runtime.Event
  alias Allay.Servers
  alias Allay.Servers.OperationLock
  alias Allay.Servers.WorldLayout

  @default_save_timeout_ms 120_000
  @default_max_backups 10

  @doc """
  Creates a backup archive of the server's directory.

  `type` is "manual" | "scheduled" | "pre-import". `opts`:

    * `:data_dir` — overrides the configured data directory (tests).
    * `:runtime` — module implementing `status/1` and `send_command/2`
      (default `Allay.Runtime`); test seam for the running-server branch.
    * `:save_timeout_ms` — how long to wait for the world save to finish
      before archiving anyway (default 120000).

  Returns `{:ok, %Backup{}}`, `{:error, :not_found}` for an unknown server, or
  `{:error, {:backup_failed, output}}` when tar fails.
  """
  def create_backup(%Scope{} = scope, server_id, type \\ "manual", opts \\ []) do
    OperationLock.run(server_id, :backup, fn ->
      create_backup_locked(scope, server_id, type, opts)
    end)
  end

  defp create_backup_locked(scope, server_id, type, opts) do
    with {:ok, server} <- Servers.get_server(scope, server_id) do
      runtime = Keyword.get(opts, :runtime, Runtime)
      running? = runtime.status(server_id).state == :running

      if running? do
        # Errors here are ignored on purpose: a flaky console must not block the
        # archive. The save-on counterpart is guaranteed by the try/after below.
        runtime.send_command(server_id, "save-off")

        save_world(
          runtime,
          server_id,
          Keyword.get(opts, :save_timeout_ms, @default_save_timeout_ms)
        )
      end

      try do
        run_backup(server, type, opts)
      after
        if running?, do: runtime.send_command(server_id, "save-on")
      end
    end
  end

  # `save-all flush` writes every chunk before Minecraft logs "Saved the
  # game", so that line marks a consistent world on disk. It is awaited on the
  # log stream rather than the RCON reply: the reply can outlive the console's
  # short RCON timeout on a large world, while the save itself keeps going.
  defp save_world(runtime, server_id, timeout_ms) do
    :ok = runtime.subscribe(server_id)

    try do
      runtime.send_command(server_id, "save-all flush")
      await_saved(server_id, System.monotonic_time(:millisecond) + timeout_ms)
    after
      runtime.unsubscribe(server_id)
    end
  end

  defp await_saved(server_id, deadline) do
    remaining = max(deadline - System.monotonic_time(:millisecond), 0)

    receive do
      %Event{server_id: ^server_id, type: :log, data: %{message: message}} ->
        if String.contains?(message, "Saved the game"),
          do: :ok,
          else: await_saved(server_id, deadline)
    after
      remaining ->
        Logger.warning(
          "backup of #{server_id}: world save not confirmed in time; archiving anyway"
        )

        :timeout
    end
  end

  defp run_backup(server, type, opts) do
    data_dir = data_dir(opts)
    backups_dir = Path.join(data_dir, "backups")
    File.mkdir_p!(backups_dir)

    filename = "#{server.id}_#{timestamp()}.tar.gz"
    archive_path = Path.join(backups_dir, filename)

    backup =
      Repo.insert!(%Backup{
        server_id: server.id,
        filename: filename,
        size_bytes: 0,
        type: type,
        status: "pending",
        server_type: server.type,
        server_version: server.version
      })

    case run_tar(server, archive_path, opts) do
      :ok ->
        size = file_size(archive_path)

        completed =
          Repo.update!(Ecto.Changeset.change(backup, status: "completed", size_bytes: size))

        apply_retention(server.id, data_dir)
        {:ok, completed}

      {:error, output} ->
        File.rm(archive_path)
        Repo.update!(Ecto.Changeset.change(backup, status: "failed"))
        {:error, {:backup_failed, output}}
    end
  end

  # tar argv: excludes MUST precede -C/paths — bsdtar (macOS) otherwise treats
  # them as file operands and errors. Exit 0 or 1 = success (1 is a benign
  # "file changed while reading" on a live server); >1 is a real failure.
  # `opts[:tar_cmd]` (default "tar") is a test seam to force the >1 branch —
  # bsdtar collapses almost every error class to exit 1, so a real failure is
  # not reproducible from the filesystem on macOS.
  defp run_tar(server, archive_path, opts) do
    parent = Path.dirname(server.directory)
    base = Path.basename(server.directory)

    args =
      ["--use-compress-program=gzip -1", "-cf", archive_path] ++
        exclude_args(server.id, base) ++
        ["-C", parent, base]

    case System.cmd(Keyword.get(opts, :tar_cmd, "tar"), args, stderr_to_stdout: true) do
      {_output, code} when code in [0, 1] -> :ok
      {output, _code} -> {:error, output}
    end
  end

  # Only the root server.jar is excluded: it is reseeded on restore and
  # re-downloadable, while plugins/*.jar and mods/*.jar are user content that
  # restore would otherwise delete. Anchoring on the directory basename keeps
  # nested server.jar files; GNU tar and bsdtar both match it that way.
  defp exclude_args(server_id, base) do
    jar_exclude = ["--exclude=#{base}/server.jar"]
    if include_logs?(server_id), do: jar_exclude, else: jar_exclude ++ ["--exclude=logs"]
  end

  # No config row → logs excluded (legacy `backupConfig?.includeLogs` is falsy).
  defp include_logs?(server_id) do
    case Repo.get_by(BackupConfig, server_id: server_id) do
      nil -> false
      config -> config.include_logs
    end
  end

  @doc """
  Lists a server's backups, newest first.
  """
  def list_backups(%Scope{}, server_id) do
    Repo.all(from b in Backup, where: b.server_id == ^server_id, order_by: [desc: b.inserted_at])
  end

  @doc """
  Fetches a single backup row scoped to `server_id`.

  Returns `{:ok, %Backup{}}` or `{:error, :backup_not_found}` (also for an
  invalid UUID, no crash on malformed input).
  """
  def get_backup(%Scope{}, server_id, backup_id) do
    case Ecto.UUID.cast(backup_id) do
      {:ok, uuid} ->
        case Repo.get_by(Backup, id: uuid, server_id: server_id) do
          nil -> {:error, :backup_not_found}
          backup -> {:ok, backup}
        end

      :error ->
        {:error, :backup_not_found}
    end
  end

  @doc """
  Restores a server's directory from a backup archive using the legacy
  rename-aside rollback: the live directory is moved to a `_pre_restore_`
  sibling (never deleted), the archive is extracted into the parent, the
  server jar is reseeded from the set-aside copy (archives exclude it), and
  the set-aside copy is removed. On any failure the partial restore is wiped
  and the set-aside directory is renamed back, leaving the original intact.

  `opts` accepts `:data_dir` and `:runtime` (test seams). Guards:
  `{:error, :backup_not_found}`, `{:error, :not_found}` (server),
  `{:error, :server_running}` when running/starting,
  `{:error, :backup_file_not_found}`, `{:error, {:restore_failed, reason}}`.
  """
  def restore_backup(%Scope{} = scope, server_id, backup_id, opts \\ []) do
    OperationLock.run(server_id, :restore, fn ->
      restore_backup_locked(scope, server_id, backup_id, opts)
    end)
  end

  defp restore_backup_locked(scope, server_id, backup_id, opts) do
    runtime = Keyword.get(opts, :runtime, Runtime)

    with {:ok, backup} <- get_backup(scope, server_id, backup_id),
         {:ok, server} <- Servers.get_server(scope, server_id),
         :ok <- ensure_not_running(runtime, server_id),
         archive_path = archive_path(backup, opts),
         :ok <- ensure_file_exists(archive_path) do
      run_restore(server, archive_path)
    end
  end

  @doc """
  Deletes a backup: unlinks the archive file (if present) and the row. No
  state guard (legacy parity). Returns `:ok` or `{:error, :backup_not_found}`.
  """
  def delete_backup(%Scope{} = scope, server_id, backup_id, opts \\ []) do
    OperationLock.run(server_id, :backup, fn ->
      delete_backup_locked(scope, server_id, backup_id, opts)
    end)
  end

  defp delete_backup_locked(scope, server_id, backup_id, opts) do
    with {:ok, backup} <- get_backup(scope, server_id, backup_id) do
      File.rm(archive_path(backup, opts))
      {:ok, _} = Repo.delete(backup)
      :ok
    end
  end

  @doc """
  Unlinks every archive file of a server that is being deleted. The rows go
  with the server through the FK cascade; without this the files would stay
  orphaned under `DATA_DIR/backups`. `opts` accepts `:data_dir`.
  """
  def delete_server_archives(server_id, opts \\ []) do
    from(b in Backup, where: b.server_id == ^server_id)
    |> Repo.all()
    |> Enum.each(&File.rm(archive_path(&1, opts)))
  end

  @doc """
  Resolves the on-disk archive path and filename for a backup, for the
  download controller. Returns `{:ok, path, filename}`,
  `{:error, :backup_not_found}`, or `{:error, :backup_file_not_found}`.
  """
  def backup_file_path(%Scope{} = scope, server_id, backup_id, opts \\ []) do
    with {:ok, backup} <- get_backup(scope, server_id, backup_id),
         path = archive_path(backup, opts),
         :ok <- ensure_file_exists(path) do
      {:ok, path, backup.filename}
    end
  end

  @doc """
  Lists completed backups of every server, newest first, with the server
  preloaded: the archives a new server can be created from.
  """
  def list_completed_backups(%Scope{}) do
    Repo.all(
      from b in Backup,
        where: b.status == "completed",
        order_by: [desc: b.inserted_at],
        preload: [:server]
    )
  end

  @doc """
  Resolves a completed backup of any server for seeding a new server.
  Returns `{:ok, backup, path}`, `{:error, :backup_not_found}`, or
  `{:error, :backup_file_not_found}`.

  No operation lock is taken on the source server: extraction only reads the
  archive, and holding the lock for minutes would block that server's own
  start and stop. If retention deletes the file mid-read, the open handle
  keeps it readable; if it is gone before, the caller fails cleanly.
  """
  def fetch_completed_backup(%Scope{}, backup_id, opts \\ []) do
    with {:ok, uuid} <- cast_backup_id(backup_id),
         %Backup{status: "completed"} = backup <- Repo.get(Backup, uuid),
         path = archive_path(backup, opts),
         :ok <- ensure_file_exists(path) do
      {:ok, backup, path}
    else
      {:error, :backup_file_not_found} -> {:error, :backup_file_not_found}
      _missing_or_incomplete -> {:error, :backup_not_found}
    end
  end

  defp cast_backup_id(backup_id) do
    case Ecto.UUID.cast(backup_id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :backup_not_found}
    end
  end

  defp ensure_not_running(runtime, server_id) do
    if runtime.status(server_id).state in [:running, :starting],
      do: {:error, :server_running},
      else: :ok
  end

  defp ensure_file_exists(path) do
    if File.exists?(path), do: :ok, else: {:error, :backup_file_not_found}
  end

  # The archive's top-level folder is the directory basename AT BACKUP TIME;
  # same server, same dir, so it lands back exactly where it was renamed from.
  defp run_restore(server, archive_path) do
    directory = server.directory
    parent = Path.dirname(directory)
    pre_restore = "#{directory}_pre_restore_#{System.system_time(:millisecond)}"

    if File.exists?(directory), do: File.rename!(directory, pre_restore)

    try do
      case System.cmd("tar", ["-xzf", archive_path, "-C", parent], stderr_to_stdout: true) do
        {_output, 0} ->
          reseed_jar(pre_restore, directory)
          finish_restore(server, pre_restore)

        {output, _code} ->
          rollback(directory, pre_restore)
          {:error, {:restore_failed, output}}
      end
    rescue
      error ->
        rollback(directory, pre_restore)
        {:error, {:restore_failed, Exception.message(error)}}
    end
  end

  # A backup taken before a Paper → Vanilla migration still holds the Paper
  # layout; restoring it as-is would make the Nether and the End look reset.
  defp finish_restore(server, pre_restore) do
    case fit_world_layout(server) do
      :ok ->
        File.rm_rf(pre_restore)
        :ok

      {:error, reason} ->
        rollback(server.directory, pre_restore)
        {:error, {:restore_failed, reason}}
    end
  end

  defp fit_world_layout(%{type: "vanilla", directory: directory}),
    do: WorldLayout.to_vanilla(directory)

  defp fit_world_layout(_server), do: :ok

  defp reseed_jar(pre_restore, directory) do
    jar = Path.join(pre_restore, "server.jar")
    if File.exists?(jar), do: File.cp!(jar, Path.join(directory, "server.jar"))
  end

  defp rollback(directory, pre_restore) do
    if File.exists?(pre_restore) do
      File.rm_rf(directory)
      File.rename!(pre_restore, directory)
    end
  end

  # Path.basename strips any directory components from the stored filename —
  # defense-in-depth against traversal, even though filenames are system-generated.
  defp archive_path(%Backup{filename: filename}, opts) do
    Path.join([data_dir(opts), "backups", Path.basename(filename)])
  end

  # Retention runs after a successful create. No config row → skip entirely
  # (legacy parity). Otherwise keep the `max_backups` (||10) newest SCHEDULED
  # rows: manual, pre-import and pre-migration backups are safety points the
  # user took on purpose and must not be rotated out by the schedule.
  # Per-item failures are swallowed so one bad unlink can't strand the rest.
  defp apply_retention(server_id, data_dir) do
    case Repo.get_by(BackupConfig, server_id: server_id) do
      nil ->
        :ok

      config ->
        max = config.max_backups || @default_max_backups

        from(b in Backup,
          where: b.server_id == ^server_id and b.type == "scheduled",
          order_by: [desc: b.inserted_at]
        )
        |> Repo.all()
        |> Enum.drop(max)
        |> Enum.each(&prune_backup(&1, data_dir))
    end
  end

  defp prune_backup(%Backup{} = backup, data_dir) do
    path = Path.join([data_dir, "backups", backup.filename])
    File.rm(path)
    Repo.delete(backup)
  rescue
    error ->
      Logger.warning("backup retention prune failed for #{backup.id}: #{inspect(error)}")
      :ok
  end

  @doc """
  Returns the server's backup config or `nil` when absent.
  """
  def get_config(%Scope{}, server_id) do
    Repo.get_by(BackupConfig, server_id: server_id)
  end

  @doc """
  Applies a partial update to the server's backup config. The row must already
  exist (legacy never created one via the API).

  Returns `{:ok, %BackupConfig{}}`, `{:error, %Ecto.Changeset{}}`, or
  `{:error, :not_found}` when no config row exists.
  """
  def update_config(%Scope{}, server_id, attrs) do
    case Repo.get_by(BackupConfig, server_id: server_id) do
      nil ->
        {:error, :not_found}

      config ->
        config
        |> BackupConfig.changeset(attrs)
        |> Repo.update()
    end
  end

  defp timestamp do
    DateTime.utc_now()
    |> DateTime.to_iso8601()
    |> String.replace(~r/[:.]/, "-")
  end

  defp file_size(path) do
    case File.stat(path) do
      {:ok, %File.Stat{size: size}} -> size
      {:error, _} -> 0
    end
  end

  defp data_dir(opts) do
    Keyword.get(opts, :data_dir) || Application.fetch_env!(:allay, :data_dir)
  end
end
