defmodule Allay.Servers do
  @moduledoc """
  Context for Minecraft server management, including lifecycle, configuration,
  sandboxed files, and archive imports. Public functions that operate on a
  server take `%Allay.Accounts.Scope{}` as the first argument.
  """

  import Ecto.Query

  alias Allay.Accounts.Scope
  alias Allay.Backups
  alias Allay.Minecraft.JarCache
  alias Allay.Minecraft.Properties
  alias Allay.Minecraft.Versions
  alias Allay.Repo
  alias Allay.Runtime
  alias Allay.Servers.Files
  alias Allay.Servers.Icon
  alias Allay.Servers.Import
  alias Allay.Servers.InstallProgress
  alias Allay.Servers.JavaGate
  alias Allay.Servers.ModpackInstall
  alias Allay.Servers.Modpacks
  alias Allay.Servers.OperationLock
  alias Allay.Servers.Plugins
  alias Allay.Servers.Provisioner
  alias Allay.Servers.RuntimeBridge
  alias Allay.Servers.Server
  alias Allay.Servers.WorldLayout

  @active_states [:running, :starting]
  @migratable_types ["vanilla", "paper"]
  @unstoppable_states [:stopped, :stopping]
  @terminal_states [:stopped, :crashed]
  @default_restart_deadline_ms 45_000
  @restart_poll_interval_ms 100
  @rcon_port_offset 10_000

  @doc """
  Returns all servers ordered by insertion time, newest first.
  """
  def list_servers(%Scope{}) do
    Repo.all(from s in Server, order_by: [desc: s.inserted_at])
  end

  @doc """
  Fetches a single server by id.

  Returns `{:ok, server}` on success, `{:error, :not_found}` for unknown ids
  or invalid UUID strings (no crash on malformed input).
  """
  def get_server(%Scope{}, id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} ->
        case Repo.get(Server, uuid) do
          nil -> {:error, :not_found}
          server -> {:ok, server}
        end

      :error ->
        {:error, :not_found}
    end
  end

  @doc """
  Provisions a new server. Delegates to `Allay.Servers.Provisioner` once
  `attrs` carries `eula_accepted: true`; otherwise `{:error, :eula_not_accepted}`.
  `attrs` may also carry the provisioning `:source` and initial `:properties`.

  `opts` accepts `:confirm_downgrade` and `:data_dir` (tests), forwarded to the
  provisioner.
  """
  def create_server(%Scope{} = scope, attrs, opts \\ []) do
    # Provisioning writes eula=true on the user's behalf, which is only
    # legitimate after they accepted the Minecraft EULA themselves.
    case Map.pop(attrs, :eula_accepted) do
      {true, provision_attrs} -> Provisioner.provision(scope, provision_attrs, opts)
      _not_accepted -> {:error, :eula_not_accepted}
    end
  end

  @doc """
  Installs a failed modpack server again, from the pack it was created from.
  Returns `{:ok, server}` once the install is running in the background, or
  `{:error, :install_not_failed}` for a server with no failed install.
  `opts` accepts `:data_dir` (tests).
  """
  def retry_install(%Scope{} = scope, id, opts \\ []) do
    with {:ok, server} <- get_server(scope, id),
         :ok <- claim_failed_install(server) do
      installing = %{server | install_state: "installing", install_error: nil}
      {:ok, _task} = ModpackInstall.start(installing, data_dir: data_dir(opts))
      {:ok, installing}
    end
  end

  # A conditional update rather than the operation lock: the install task
  # takes that lock itself, so holding it here would make the retry collide
  # with its own install. Two concurrent retries cannot both claim the row.
  defp claim_failed_install(%Server{id: id}) do
    query = from s in Server, where: s.id == ^id and s.install_state == "failed"

    case Repo.update_all(query, set: [install_state: "installing", install_error: nil]) do
      {1, _rows} -> :ok
      {0, _rows} -> {:error, :install_not_failed}
    end
  end

  @doc "The progress of a modpack install that is running, or nil."
  def install_progress(id), do: InstallProgress.get(id)

  @doc "Searches Modrinth for modpacks a dedicated server can run."
  def search_modpacks(%Scope{}, query, offset), do: Modpacks.search(query, offset)

  @doc "Lists a Modrinth modpack's versions on a loader Allay installs."
  def modpack_versions(%Scope{}, project_id), do: Modpacks.versions(project_id)

  @doc "Starts a staged upload of a `.mrpack` a new server will be created from."
  def begin_modpack_upload(%Scope{} = scope, filename, opts \\ []) do
    Import.begin_for_new_server(scope, filename, opts)
  end

  @doc "Reads the staged `.mrpack` upload `import_id`."
  def read_modpack_upload(import_id, opts \\ []), do: Modpacks.read_upload(import_id, opts)

  @doc "Lists entries in a directory within a server's sandboxed filesystem."
  def list_entries(%Scope{} = scope, server_id, relative_path \\ "") do
    Files.list_entries(scope, server_id, relative_path)
  end

  @doc "Reads a file within a server's sandboxed filesystem."
  def read_file(%Scope{} = scope, server_id, relative_path, encoding) do
    Files.read_file(scope, server_id, relative_path, encoding)
  end

  @doc "Writes a file within a server's sandboxed filesystem."
  def write_file(%Scope{} = scope, server_id, relative_path, content) do
    Files.write_file(scope, server_id, relative_path, content)
  end

  @doc "Creates a directory within a server's sandboxed filesystem."
  def mkdir(%Scope{} = scope, server_id, relative_path) do
    Files.mkdir(scope, server_id, relative_path)
  end

  @doc "Deletes a file or directory within a server's sandboxed filesystem."
  def delete_path(%Scope{} = scope, server_id, relative_path) do
    Files.delete_path(scope, server_id, relative_path)
  end

  @doc "Moves a file or directory within a server's sandboxed filesystem."
  def rename_path(%Scope{} = scope, server_id, old_path, new_path) do
    Files.rename_path(scope, server_id, old_path, new_path)
  end

  @doc "Resolves a sandboxed server file for download."
  def download_path(%Scope{} = scope, server_id, relative_path) do
    Files.download_path(scope, server_id, relative_path)
  end

  @doc "Prepares a temporary path for a streamed server file upload."
  def prepare_upload(%Scope{} = scope, server_id, relative_path) do
    Files.prepare_upload(scope, server_id, relative_path)
  end

  @doc "Atomically commits a streamed server file upload."
  def commit_upload(%Scope{} = scope, server_id, relative_path, temporary, size) do
    Files.commit_upload(scope, server_id, relative_path, temporary, size)
  end

  @doc "Starts a staged archive import for a stopped server."
  def begin_import(%Scope{} = scope, server_id, filename, opts \\ []) do
    Import.begin(scope, server_id, filename, opts)
  end

  @doc "Starts a staged archive upload that a new server will be created from."
  def begin_import_for_new_server(%Scope{} = scope, filename, opts \\ []) do
    Import.begin_for_new_server(scope, filename, opts)
  end

  @doc "Analyzes a staged server archive."
  def analyze_import(import_id, opts \\ []) do
    Import.analyze(import_id, opts)
  end

  @doc "Discards a staged server archive."
  def discard_import(import_id, opts \\ []) do
    Import.discard(import_id, opts)
  end

  @doc "Imports selected archive contents into a stopped server."
  def execute_import(%Scope{} = scope, server_id, import_id, selection, opts \\ []) do
    Import.execute(scope, server_id, import_id, selection, opts)
  end

  @doc "Lists a Paper server's plugin jars with their Modrinth project and available update."
  def list_plugins(%Scope{} = scope, server_id), do: Plugins.list(scope, server_id)

  @doc "Searches Modrinth for plugins that run on a Paper server's version."
  def search_plugins(%Scope{} = scope, server_id, query, offset) do
    Plugins.search(scope, server_id, query, offset)
  end

  @doc "Installs a Modrinth project, and the projects it requires, into a Paper server."
  def install_plugin(%Scope{} = scope, server_id, project_id) do
    Plugins.install(scope, server_id, project_id)
  end

  @doc "Replaces a plugin jar with the newest compatible version of its Modrinth project."
  def update_plugin(%Scope{} = scope, server_id, filename) do
    Plugins.update(scope, server_id, filename)
  end

  @doc "Enables or disables a plugin jar."
  def set_plugin_enabled(%Scope{} = scope, server_id, filename, enabled?) do
    Plugins.set_enabled(scope, server_id, filename, enabled?)
  end

  @doc "Deletes a plugin jar, keeping its data folder."
  def remove_plugin(%Scope{} = scope, server_id, filename) do
    Plugins.remove(scope, server_id, filename)
  end

  @doc """
  Updates a server's editable fields (name, port, ram, flags). On a port
  change, syncs `server-port` in the on-disk `server.properties` file (legacy
  PATCH /:id parity).

  Returns `{:ok, server}`, `{:error, :not_found}`, `{:error, :port_in_use}` for
  a duplicate port, or `{:error, changeset}` for validation failures.
  """
  def update_server(%Scope{} = scope, id, attrs) do
    OperationLock.run(id, :configuration, fn -> update_server_locked(scope, id, attrs) end)
  end

  defp update_server_locked(scope, id, attrs) do
    with {:ok, server} <- get_server(scope, id),
         changeset = server |> Server.update_changeset(attrs) |> put_rcon_port_change(),
         {:ok, updated} <- persist(changeset) do
      sync_port_properties(server, updated)
      {:ok, updated}
    end
  end

  # When the game port moves, the derived RCON port moves with it (port +
  # offset) so a freed game port doesn't strand its RCON port and block a
  # later server from claiming it. No-op when the port isn't changing.
  defp put_rcon_port_change(%Ecto.Changeset{} = changeset) do
    case Ecto.Changeset.get_change(changeset, :port) do
      nil -> changeset
      new_port -> Ecto.Changeset.put_change(changeset, :rcon_port, new_port + @rcon_port_offset)
    end
  end

  @doc """
  Updates a server's config fields (name, ram, jvm_args, java_path, flags,
  restart_limit, restart_schedule). Returns `{:ok, server, needs_restart}`.

  `needs_restart` is true only when the server is running AND one of ram,
  jvm_args, or java_path changed (legacy PATCH /:id/config parity).
  """
  def update_server_config(%Scope{} = scope, id, attrs) do
    with {:ok, server} <- get_server(scope, id),
         changeset = Server.config_changeset(server, attrs),
         {:ok, updated} <- persist(changeset) do
      # Plan 5: restart_scheduler live re-registration on restart_schedule change.
      {:ok, updated, needs_restart?(id, changeset)}
    end
  end

  @doc """
  Persists the server's `icon_path` column inside the server operation lock.
  Pass `nil` to clear it. Icon use cases manage the on-disk file. Returns `:ok`.
  """
  def set_icon_path(%Scope{} = scope, id, icon_path) do
    OperationLock.run(id, :file_write, fn -> set_icon_path_locked(scope, id, icon_path) end)
  end

  @doc "Processes and stores a server icon inside the server operation lock."
  def store_icon(%Scope{} = scope, id, image_bytes) when is_binary(image_bytes) do
    Icon.store(scope, id, image_bytes)
  end

  @doc "Removes a server icon inside the server operation lock."
  def delete_icon(%Scope{} = scope, id) do
    Icon.delete(scope, id)
  end

  defp set_icon_path_locked(scope, id, icon_path) do
    with {:ok, server} <- get_server(scope, id) do
      server
      |> Ecto.Changeset.change(icon_path: icon_path)
      |> Repo.update()
      |> case do
        {:ok, _} -> :ok
        {:error, changeset} -> {:error, changeset}
      end
    end
  end

  @doc """
  Returns the server's parsed `server.properties` as a `{key => value}` map,
  without the Allay-managed RCON keys. An absent file yields `{:ok, %{}}`
  (legacy GET /:id/properties parity).
  """
  def get_properties(%Scope{} = scope, id) do
    with {:ok, server} <- get_server(scope, id) do
      path = Path.join(server.directory, "server.properties")

      case File.read(path) do
        {:ok, raw} -> {:ok, raw |> Properties.parse() |> Map.drop(Properties.rcon_keys())}
        {:error, _} -> {:ok, %{}}
      end
    end
  end

  @doc """
  Serializes `props` (a full key-value map) to the server's `server.properties`,
  replacing the file. User values for the RCON keys are discarded and the
  provisioned credentials are written instead. If the map carries a differing
  `server-port`, the DB port follows it (and `rcon_port`); a port already held
  by another server is surfaced as `port_conflict: true` and the DB is left
  untouched (legacy silently skipped the update — here the conflict is
  reported).

  Returns `{:ok, %{needs_restart: bool, port_conflict: bool}}`.
  """
  def put_properties(%Scope{} = scope, id, props) when is_map(props) do
    OperationLock.run(id, :configuration, fn ->
      put_properties_locked(scope, id, props)
    end)
  end

  defp put_properties_locked(scope, id, props) do
    with {:ok, server} <- get_server(scope, id) do
      needs_restart = Runtime.status(id).state == :running

      {port_conflict, server} = sync_db_port(server, props["server-port"])

      props
      |> Map.drop(Properties.rcon_keys())
      |> Properties.serialize()
      |> write_properties!(server)

      {:ok, %{needs_restart: needs_restart, port_conflict: port_conflict}}
    end
  end

  @doc """
  Returns the raw `server.properties` content (comment-preserving), without the
  Allay-managed RCON lines. `{:error, :properties_not_found}` when the file is
  absent.
  """
  def get_properties_raw(%Scope{} = scope, id) do
    with {:ok, server} <- get_server(scope, id) do
      case File.read(properties_path(server)) do
        {:ok, raw} -> {:ok, Properties.drop_keys(raw, Properties.rcon_keys())}
        {:error, _} -> {:error, :properties_not_found}
      end
    end
  end

  @doc """
  Writes `content` to `server.properties` with the RCON keys forced to the
  provisioned credentials. Port-sync semantics match `put_properties/3`, with
  the new port parsed from the raw content.

  `needs_restart` is captured BEFORE the write (legacy raw-endpoint parity).
  Returns `{:ok, %{needs_restart: bool, port_conflict: bool}}`.
  """
  def put_properties_raw(%Scope{} = scope, id, content) when is_binary(content) do
    OperationLock.run(id, :configuration, fn ->
      put_properties_raw_locked(scope, id, content)
    end)
  end

  defp put_properties_raw_locked(scope, id, content) do
    with {:ok, server} <- get_server(scope, id) do
      needs_restart = Runtime.status(id).state == :running

      {port_conflict, server} =
        sync_db_port(server, content |> Properties.parse() |> Map.get("server-port"))

      write_properties!(content, server)

      {:ok, %{needs_restart: needs_restart, port_conflict: port_conflict}}
    end
  end

  defp properties_path(%Server{directory: directory}) do
    Path.join(directory, "server.properties")
  end

  defp write_properties!(raw, %Server{} = server) do
    File.write!(
      properties_path(server),
      Properties.put_rcon(raw, server.rcon_port, server.rcon_password)
    )
  end

  # Reconciles the DB port with a `server-port` value supplied via properties.
  # Returns `{port_conflict, server}`: the flag is true only when the requested
  # port is held by another server (the file still carries the user's value),
  # and `server` is the row the file is written from, so `rcon.port` follows a
  # port change. No DB write happens on no-change or conflict.
  defp sync_db_port(server, nil), do: {false, server}

  defp sync_db_port(%Server{} = server, raw_port) do
    case Integer.parse(raw_port) do
      {new_port, ""} when new_port != server.port ->
        if port_held_by_other?(new_port, server.id) do
          {true, server}
        else
          updated =
            server
            |> Ecto.Changeset.change(port: new_port, rcon_port: new_port + @rcon_port_offset)
            |> Repo.update!()

          {false, updated}
        end

      _ ->
        {false, server}
    end
  end

  defp port_held_by_other?(port, server_id) do
    Repo.exists?(from s in Server, where: s.port == ^port and s.id != ^server_id)
  end

  defp persist(changeset) do
    case Repo.update(changeset) do
      {:ok, server} -> {:ok, server}
      {:error, changeset} -> map_changeset_error(changeset)
    end
  end

  # A unique_constraint violation on port surfaces as a changeset error keyed
  # :port; translate it to the typed :port_in_use the FallbackController maps
  # to 409 PORT_IN_USE (distinct from a 400 VALIDATION_ERROR).
  defp map_changeset_error(%Ecto.Changeset{errors: errors} = changeset) do
    case errors[:port] do
      {_msg, opts} ->
        if Keyword.get(opts, :constraint) == :unique,
          do: {:error, :port_in_use},
          else: {:error, changeset}

      _ ->
        {:error, changeset}
    end
  end

  defp sync_port_properties(%Server{port: old_port}, %Server{port: new_port})
       when old_port == new_port,
       do: :ok

  defp sync_port_properties(_old, %Server{
         directory: directory,
         port: new_port,
         rcon_port: new_rcon_port
       }) do
    path = Path.join(directory, "server.properties")

    case File.read(path) do
      {:ok, raw} ->
        updated =
          raw
          |> Properties.put_key("server-port", new_port)
          |> Properties.put_key("rcon.port", new_rcon_port)

        File.write(path, updated)

      {:error, _} ->
        :ok
    end
  end

  @restart_keys [:ram_min_mb, :ram_max_mb, :jvm_args, :java_path]

  defp needs_restart?(id, changeset) do
    running? = Runtime.status(id).state == :running
    touched_runtime? = Enum.any?(@restart_keys, &Map.has_key?(changeset.changes, &1))
    running? and touched_runtime?
  end

  @doc """
  Resolves a runtime spec for the server and starts its process.

  `opts` accepts `:env` (passed to the runtime) and `:spec_overrides` (a
  keyword merged into the built `%Runtime.Spec{}`, test seam). Runtime preflight
  errors (`:server_jar_not_found`, `:server_dir_not_found`) pass through;
  `:already_running` maps to `{:error, :already_running}`.

  Returns `{:ok, status_map}` once the instance is started.
  """
  def start_server(%Scope{} = scope, id, opts \\ []) do
    OperationLock.run(id, :lifecycle, fn -> start_server_locked(scope, id, opts) end)
  end

  defp start_server_locked(scope, id, opts) do
    with {:ok, server} <- get_server(scope, id),
         :ok <- ensure_installed(server),
         {:ok, spec} <- RuntimeBridge.build_spec(server, opts),
         {:ok, _pid} <- Runtime.start_server(spec, opts[:env] || []) do
      {:ok, Runtime.status(id)}
    end
  end

  defp ensure_installed(%Server{install_state: nil}), do: :ok
  defp ensure_installed(%Server{install_state: "installing"}), do: {:error, :server_installing}
  defp ensure_installed(%Server{install_state: "failed"}), do: {:error, :install_failed}

  @doc """
  Stops the server's running process gracefully.

  Returns `{:error, :not_running}` when the instance is already stopped or
  stopping (legacy guard parity: a crashed instance IS stoppable). Otherwise
  returns `{:ok, status_map}`.

  Named `stop_server_process` to avoid clashing with delete semantics; the
  controller maps it to the stop route.
  """
  def stop_server_process(%Scope{} = scope, id) do
    OperationLock.run(id, :lifecycle, fn -> stop_server_process_locked(scope, id) end)
  end

  defp stop_server_process_locked(scope, id) do
    with {:ok, _server} <- get_server(scope, id) do
      if Runtime.status(id).state in @unstoppable_states do
        {:error, :not_running}
      else
        :ok = Runtime.stop_server(id)
        {:ok, Runtime.status(id)}
      end
    end
  end

  @doc """
  Stops the server, waits for its process to exit, and starts it again under a
  single lifecycle lock, so no other operation can slip in between.

  The stop is asynchronous (RCON `stop`, then SIGTERM/SIGKILL) and the runtime
  stays `:stopping` until the OS process exits; starting before that would hit
  the runtime's live-state guard. The wait is bounded by `:restart_deadline_ms`
  (app env, default 45 s). `opts` is forwarded to `start_server/3`.

  Returns `{:ok, status_map}`, `{:error, :not_running}` when there is nothing
  to restart, `{:error, :stop_timeout}`, or a start error.
  """
  def restart_server(%Scope{} = scope, id, opts \\ []) do
    OperationLock.run(id, :lifecycle, fn -> restart_server_locked(scope, id, opts) end)
  end

  defp restart_server_locked(scope, id, opts) do
    with {:ok, _status} <- stop_server_process_locked(scope, id),
         :ok <- await_stopped(id, System.monotonic_time(:millisecond) + restart_deadline_ms()) do
      start_server_locked(scope, id, opts)
    end
  end

  defp await_stopped(id, deadline) do
    cond do
      Runtime.status(id).state in @terminal_states ->
        :ok

      System.monotonic_time(:millisecond) >= deadline ->
        {:error, :stop_timeout}

      true ->
        Process.sleep(@restart_poll_interval_ms)
        await_stopped(id, deadline)
    end
  end

  defp restart_deadline_ms do
    Application.get_env(:allay, :restart_deadline_ms, @default_restart_deadline_ms)
  end

  @doc """
  Force-kills the server's process (SIGKILL). No state guard (legacy parity:
  killing a never-started server is a no-op that reports stopped). Returns
  `{:ok, status_map}`.
  """
  def kill_server(%Scope{} = scope, id) do
    OperationLock.run(id, :lifecycle, fn -> kill_server_locked(scope, id) end)
  end

  defp kill_server_locked(scope, id) do
    with {:ok, _server} <- get_server(scope, id) do
      case Runtime.kill_server(id) do
        :ok -> {:ok, Runtime.status(id)}
        {:error, :not_found} -> {:ok, Runtime.status(id)}
      end
    end
  end

  @doc """
  Sends a console command to the running server over RCON.

  A blank or non-string command returns `{:error, :invalid_command}`. A missing
  instance maps to `{:error, :not_running}` (no instance = not running for
  command purposes). Any RCON failure (closed connection, timeout, refused
  connection, malformed reply) maps to `{:error, :command_failed}`. Returns
  `{:ok, output}` on success.
  """
  def send_command(%Scope{} = scope, id, command) do
    with :ok <- validate_command(command),
         {:ok, _server} <- get_server(scope, id) do
      case Runtime.send_command(id, command) do
        {:ok, output} -> {:ok, output}
        {:error, :not_running} -> {:error, :not_running}
        {:error, :not_found} -> {:error, :not_running}
        {:error, _rcon_reason} -> {:error, :command_failed}
      end
    end
  end

  @doc """
  Returns the server's recent log lines rendered as `"[<ISO>] <message>"`
  strings (legacy REST parity). Returns `{:ok, [string]}`.
  """
  def server_logs(%Scope{} = scope, id, lines \\ 100) do
    with {:ok, _server} <- get_server(scope, id) do
      rendered =
        id
        |> Runtime.logs(lines)
        |> Enum.map(fn %{timestamp: ts, message: message} ->
          "[#{DateTime.to_iso8601(ts)}] #{message}"
        end)

      {:ok, rendered}
    end
  end

  @doc """
  Returns the server's current runtime status map. `{:ok, status_map}`.
  """
  def server_status(%Scope{} = scope, id) do
    with {:ok, _server} <- get_server(scope, id) do
      {:ok, Runtime.status(id)}
    end
  end

  @doc """
  Deletes a server: stops any active instance, tears down its runtime entry,
  removes the on-disk directory and backup archives, cancels its pending
  backup/restart jobs, and deletes the row (cascading backup rows and config).
  `opts` accepts `:data_dir` (test seam). Returns `:ok`.
  """
  def delete_server(%Scope{} = scope, id, opts \\ []) do
    OperationLock.run(id, :delete, fn -> delete_server_locked(scope, id, opts) end)
  end

  defp delete_server_locked(scope, id, opts) do
    with {:ok, server} <- get_server(scope, id) do
      if Runtime.status(id).state in @active_states do
        Runtime.stop_server(id)
      end

      Runtime.remove_instance(id)
      Runtime.forget_player_activity(id)
      File.rm_rf(server.directory)
      File.rm(ModpackInstall.pack_path(server.id, data_dir(opts)))
      Backups.delete_server_archives(server.id, opts)
      cancel_pending_jobs(server.id)
      {:ok, _} = Repo.delete(server)
      :ok
    end
  end

  # Jobs already executing are not killed: they hold this server's operation
  # lock, so delete cannot be running concurrently with them anyway.
  defp cancel_pending_jobs(server_id) do
    Oban.Job.query(
      args: %{"server_id" => server_id},
      state: ["available", "scheduled", "retryable"]
    )
    |> Oban.cancel_all_jobs()
  end

  @doc """
  Migrates a server to a new type/version: type guard → server 404 →
  running/starting guard → downgrade guard → java gate → manual backup → jar
  download → world layout conversion (to Vanilla only) → atomic jar swap +
  row update. A failed swap or row update puts the previous server.jar back;
  the pre-migration backup covers the world.

  `type` must be "vanilla" | "paper". `opts` accepts `:confirm_downgrade`
  (required to move to an older version) plus `:data_dir`, `:runtime`, and
  `:tar_cmd` (test seams forwarded to `Allay.Backups` / `JarCache`).

  Returns `{:ok, %{backup_id, migration: %{from_type, from_version, to_type,
  to_version}}}` with the PRE-update values, or one of `{:error,
  :invalid_server_type}`, `{:error, :not_found}`,
  `{:error, :migration_server_running}`, `{:error, :downgrade_not_confirmed}`,
  the java-gate error tuples, `{:error, {:backup_failed, _}}`, `{:error,
  {:world_layout_failed, reason}}`, or `{:error, {:jar_download_failed,
  message}}`.
  """
  def migrate_server(%Scope{} = scope, id, type, version, opts \\ []) do
    OperationLock.run(id, :migration, fn ->
      migrate_server_locked(scope, id, type, version, opts)
    end)
  end

  defp migrate_server_locked(scope, id, type, version, opts) do
    runtime = Keyword.get(opts, :runtime, Runtime)

    with :ok <- validate_migration_type(type),
         {:ok, server} <- get_server(scope, id),
         :ok <- ensure_migratable_software(server),
         :ok <- ensure_migratable(runtime, server.id),
         :ok <- ensure_downgrade_confirmed(server.version, version, opts),
         {:ok, major} <- JavaGate.assert_available(type, version),
         {:ok, backup} <- create_migration_backup(scope, server.id, opts),
         {:ok, jar_path} <- fetch_migration_jar(type, version, opts),
         :ok <- prepare_world_layout(server, type),
         :ok <- swap_server_jar(server, jar_path, &update_migrated_row(&1, type, version, major)) do
      {:ok,
       %{
         backup_id: backup.id,
         migration: %{
           from_type: server.type,
           from_version: server.version,
           to_type: type,
           to_version: version
         }
       }}
    end
  end

  defp validate_migration_type(type) when type in @migratable_types, do: :ok
  defp validate_migration_type(_type), do: {:error, :invalid_server_type}

  # A modded server's mods target its loader and Minecraft version; swapping
  # either would leave them unable to load.
  defp ensure_migratable_software(%Server{type: type}) when type in @migratable_types, do: :ok
  defp ensure_migratable_software(%Server{}), do: {:error, :migration_unsupported}

  defp ensure_migratable(runtime, id) do
    if runtime.status(id).state in @active_states,
      do: {:error, :migration_server_running},
      else: :ok
  end

  defp create_migration_backup(scope, server_id, opts) do
    backup_opts = Keyword.take(opts, [:data_dir, :runtime, :tar_cmd, :save_timeout_ms])
    Backups.create_backup(scope, server_id, "pre-migration", backup_opts)
  end

  defp fetch_migration_jar(type, version, opts) do
    type_atom = migration_type_atom(type)
    jar_opts = Keyword.take(opts, [:data_dir])

    with {:ok, spec} <- Versions.download_spec(type_atom, version),
         {:ok, path} <- JarCache.fetch(type_atom, version, spec, jar_opts) do
      {:ok, path}
    else
      {:error, message} -> {:error, {:jar_download_failed, message}}
    end
  end

  # Runs before the jar swap so a conversion failure leaves the server
  # untouched. If the swap then fails, the server stays on Paper with a Vanilla
  # layout, which Paper converts back on its own at startup.
  defp prepare_world_layout(%Server{directory: directory}, "vanilla") do
    case WorldLayout.to_vanilla(directory) do
      :ok -> :ok
      {:error, reason} -> {:error, {:world_layout_failed, reason}}
    end
  end

  defp prepare_world_layout(_server, _type), do: :ok

  # No rollback (legacy parity): unlink the old jar, then copy the new one in.
  # rm/cp failures surface as the same typed tuple as a failed download — the
  # pre-migration backup is the recovery path either way.
  # The new JAR is staged next to server.jar and renamed over it, keeping the
  # old one aside until the row update succeeds; any failure puts the old JAR
  # back, so a failed migration never leaves the server without a runnable
  # jar or with a row that disagrees with the jar on disk.
  defp swap_server_jar(%Server{directory: directory} = server, jar_path, update_row) do
    server_jar = Path.join(directory, "server.jar")
    staged_jar = server_jar <> ".migrating"
    previous_jar = server_jar <> ".previous"

    with :ok <- File.cp(jar_path, staged_jar),
         :ok <- set_aside(server_jar, previous_jar),
         :ok <- File.rename(staged_jar, server_jar),
         {:ok, _updated} <- update_row.(server) do
      File.rm(previous_jar)
      :ok
    else
      {:error, reason} ->
        File.rm(staged_jar)
        if File.exists?(previous_jar), do: File.rename(previous_jar, server_jar)
        {:error, {:jar_download_failed, "Failed to swap server.jar: #{inspect(reason)}"}}
    end
  end

  defp set_aside(server_jar, previous_jar) do
    if File.exists?(server_jar), do: File.rename(server_jar, previous_jar), else: :ok
  end

  # Opening a world in an older version can corrupt it, so moving to an older
  # version needs an explicit `confirm_downgrade: true`.
  defp ensure_downgrade_confirmed(from_version, to_version, opts) do
    if downgrade?(from_version, to_version) and not Keyword.get(opts, :confirm_downgrade, false),
      do: {:error, :downgrade_not_confirmed},
      else: :ok
  end

  @doc false
  def downgrade?(from_version, to_version) do
    version_segments(to_version) < version_segments(from_version)
  end

  # "1.21.11" -> [1, 21, 11]; "26.4-rc-2" -> [26, 4]. Pre-release suffixes
  # are ignored, so moving between a release and its own RC is not flagged.
  defp version_segments(version) do
    version
    |> String.split(~r/[^0-9.]/, parts: 2)
    |> hd()
    |> String.split(".", trim: true)
    |> Enum.map(&String.to_integer/1)
  end

  defp update_migrated_row(server, type, version, major) do
    server
    |> Ecto.Changeset.change(type: type, version: version, java_version: to_string(major))
    |> Repo.update()
  end

  defp migration_type_atom("vanilla"), do: :vanilla
  defp migration_type_atom("paper"), do: :paper

  defp data_dir(opts) do
    Keyword.get(opts, :data_dir) || Application.fetch_env!(:allay, :data_dir)
  end

  defp validate_command(command) when is_binary(command) do
    if String.trim(command) == "", do: {:error, :invalid_command}, else: :ok
  end

  defp validate_command(_), do: {:error, :invalid_command}
end
