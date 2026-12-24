defmodule Allay.Servers.Provisioner do
  @moduledoc """
  Explicit server provisioning pipeline: validate → resolve the source →
  downgrade guard → java gate → jar fetch → filesystem setup → DB insert,
  with on-failure disk cleanup.

  A server starts from one of four sources:

    * `:blank` — an empty directory; Minecraft generates the world on first
      start, using any initial properties (seed, world type…).
    * `{:backup, backup_id}` — a completed backup of any server, extracted
      whole (archives hold a single top folder, the source server's id).
    * `{:import, import_id, selection}` — an uploaded archive staged by the
      import session, extracted through the same selection rules as an import
      into an existing server.
    * `{:modpack, {:modrinth, project_id, version_id} | {:upload, import_id}}`
      — a modpack. Its download can run to hundreds of megabytes, so the row
      is inserted at once in the `installing` state and
      `Allay.Servers.ModpackInstall` installs it in the background.

  Whatever the source, `server.properties` ends with the initial properties,
  the new port and Allay's RCON credentials, and a Vanilla server gets the
  world in the Vanilla layout (`Allay.Servers.WorldLayout`).

  Deliberate deltas from the legacy backend: the Java gate runs before any
  filesystem work, RCON is provisioned at create time (the legacy backend
  drove commands over stdin and never enabled RCON), and a mid-pipeline
  failure removes the half-created directory instead of leaving garbage.
  """

  alias Allay.Accounts.Scope
  alias Allay.Backups
  alias Allay.Backups.BackupConfig
  alias Allay.Minecraft.JarCache
  alias Allay.Minecraft.Properties
  alias Allay.Minecraft.Versions
  alias Allay.Repo
  alias Allay.Servers
  alias Allay.Servers.Import.Analyzer
  alias Allay.Servers.Import.Extractor
  alias Allay.Servers.Import.Session
  alias Allay.Servers.InitialProperties
  alias Allay.Servers.JavaGate
  alias Allay.Servers.ModpackInstall
  alias Allay.Servers.Modpacks
  alias Allay.Servers.Server
  alias Allay.Servers.WorldLayout

  @rcon_port_offset 10_000
  @default_level_name "world"

  @doc """
  Provisions a new server from `attrs`.

  Besides the `Server` fields, `attrs` may carry `:source` (`:blank` by
  default, see the moduledoc) and `:properties` (initial `server.properties`
  values, see `Allay.Servers.InitialProperties`).

  Returns `{:ok, server}` on success, `{:error, :port_in_use}` for a duplicate
  port (unique-constraint race), `{:error, changeset}` for validation or
  DB-constraint failures, `{:error, :downgrade_not_confirmed}` when the server
  would run an older version than the backup's world, the source errors (`:backup_not_found`,
  `:backup_file_not_found`, `:import_not_found`, `:empty_selection`), or a
  tagged tuple (`:java_lookup_failed`, `:java_runtime_unavailable`,
  `:provision_failed`) for pipeline failures.

  `opts` accepts `:confirm_downgrade` (required to create a server on an
  older version than the backup's) and `:data_dir` to override the
  configured data directory (tests).
  """
  def provision(%Scope{} = scope, attrs, opts \\ []) do
    case Map.pop(attrs, :source, :blank) do
      {{:modpack, pack_source}, attrs} -> provision_modpack(attrs, pack_source, opts)
      {source, attrs} -> provision_from(scope, source, attrs, opts)
    end
  end

  defp provision_from(scope, source, attrs, opts) do
    {property_attrs, attrs} = Map.pop(attrs, :properties, %{})
    changeset = Server.create_changeset(%Server{}, attrs)

    with {:ok, _} <- validate(changeset),
         {:ok, properties} <- InitialProperties.validate(property_attrs),
         type = Map.fetch!(changeset.changes, :type),
         :ok <- ensure_downloadable_type(type),
         version = Map.fetch!(changeset.changes, :version),
         {:ok, seed} <- resolve_source(scope, source, opts),
         :ok <- ensure_downgrade_confirmed(seed, version, opts),
         {:ok, major} <- JavaGate.assert_available(type, version),
         data_dir = data_dir(opts),
         {:ok, jar_path} <- fetch_jar(type, version, data_dir) do
      changeset
      |> build(%{
        type: type,
        port: Map.fetch!(changeset.changes, :port),
        major: major,
        jar_path: jar_path,
        data_dir: data_dir,
        seed: seed,
        properties: properties
      })
      |> discard_import_session(seed, opts)
    end
  end

  # Inserts the row and its directory now; ModpackInstall fills the directory.
  # An uploaded pack moves out of its expiring import session first, so a
  # failed install can be retried from it.
  defp provision_modpack(attrs, pack_source, opts) do
    {start_after_install?, attrs} = Map.pop(attrs, :start_after_install, false)
    {_properties, attrs} = Map.pop(attrs, :properties, %{})

    with {:ok, pack} <- Modpacks.resolve(pack_source, opts),
         changeset = modpack_changeset(attrs, pack),
         {:ok, _} <- validate(changeset),
         {:ok, major} <- JavaGate.assert_available(pack.loader, pack.minecraft_version),
         data_dir = data_dir(opts),
         {:ok, server} <- insert_installing(changeset, major, data_dir, pack) do
      {:ok, _task} =
        ModpackInstall.start(server,
          data_dir: data_dir,
          start_after_install: start_after_install?
        )

      {:ok, server}
    end
  end

  # The loader, its version and the pack come from the pack itself, never
  # from the request.
  defp modpack_changeset(attrs, pack) do
    %Server{}
    |> Server.create_changeset(
      Map.merge(attrs, %{type: pack.loader, version: pack.minecraft_version})
    )
    |> Ecto.Changeset.change(
      loader_version: pack.loader_version,
      install_state: "installing",
      modpack: pack.metadata
    )
  end

  defp insert_installing(changeset, major, data_dir, pack) do
    id = Ecto.UUID.generate()
    directory = Path.join([data_dir, "servers", id])
    port = Map.fetch!(changeset.changes, :port)
    rcon = %{port: port + @rcon_port_offset, password: rcon_password()}

    with :ok <- File.mkdir_p(directory),
         :ok <- keep_uploaded_pack(pack, id, data_dir) do
      case insert(changeset, id, major, directory, rcon) do
        {:ok, server} ->
          {:ok, server}

        error ->
          File.rm(ModpackInstall.pack_path(id, data_dir))
          error
      end
    else
      {:error, reason} ->
        File.rm_rf(directory)
        {:error, {:provision_failed, "Could not prepare the server: #{inspect(reason)}"}}
    end
  end

  defp keep_uploaded_pack(%{upload_path: nil}, _id, _data_dir), do: :ok

  defp keep_uploaded_pack(%{upload_path: upload_path, import_id: import_id}, id, data_dir) do
    destination = ModpackInstall.pack_path(id, data_dir)

    with :ok <- File.mkdir_p(Path.dirname(destination)),
         :ok <- File.cp(upload_path, destination) do
      Session.delete(import_id, data_dir: data_dir)
    end
  end

  # These sources install Vanilla or Paper from their download APIs; a mod
  # loader server only comes from a modpack.
  defp ensure_downloadable_type(type) when type in ["vanilla", "paper"], do: :ok
  defp ensure_downloadable_type(_loader_type), do: {:error, :invalid_server_type}

  defp validate(%Ecto.Changeset{valid?: true} = changeset), do: {:ok, changeset}
  defp validate(%Ecto.Changeset{} = changeset), do: {:error, changeset}

  defp resolve_source(_scope, :blank, _opts), do: {:ok, %{kind: :blank, source_version: nil}}

  defp resolve_source(scope, {:backup, backup_id}, opts) do
    with {:ok, backup, archive_path} <- Backups.fetch_completed_backup(scope, backup_id, opts) do
      {:ok, %{kind: :backup, archive_path: archive_path, source_version: backup.server_version}}
    end
  end

  # Uploaded archives carry no trustworthy version, so the downgrade guard
  # cannot run; the client asks the user which version the world is from.
  defp resolve_source(_scope, {:import, import_id, selection}, opts) do
    with {:ok, archive_path} <- Session.archive_path(import_id, opts),
         {:ok, analysis} <- Analyzer.analyze(archive_path),
         {:ok, selected} <- select_import_paths(analysis, selection) do
      {:ok,
       %{
         kind: :import,
         import_id: import_id,
         archive_path: archive_path,
         analysis: analysis,
         selected: selected,
         source_version: nil
       }}
    end
  end

  defp select_import_paths(analysis, selection) do
    case Extractor.select_paths(analysis.categories, selection, analysis.entries) do
      [] -> {:error, :empty_selection}
      paths -> {:ok, paths}
    end
  end

  # Opening a world in an older version can corrupt it, so creating a server
  # below the backup's version needs an explicit `confirm_downgrade: true`,
  # as migration does.
  defp ensure_downgrade_confirmed(%{source_version: nil}, _version, _opts), do: :ok

  defp ensure_downgrade_confirmed(%{source_version: source_version}, version, opts) do
    if Servers.downgrade?(source_version, version) and
         not Keyword.get(opts, :confirm_downgrade, false),
       do: {:error, :downgrade_not_confirmed},
       else: :ok
  end

  defp fetch_jar(type, version, data_dir) do
    with {:ok, spec} <- Versions.download_spec(String.to_existing_atom(type), version),
         {:ok, jar_path} <- JarCache.fetch(type, version, spec, data_dir: data_dir) do
      {:ok, jar_path}
    else
      {:error, message} -> {:error, {:provision_failed, message}}
    end
  end

  defp build(changeset, plan) do
    id = Ecto.UUID.generate()
    directory = Path.join([plan.data_dir, "servers", id])
    rcon = %{port: plan.port + @rcon_port_offset, password: rcon_password()}

    try do
      File.mkdir_p!(directory)

      with :ok <- seed_contents(directory, plan.seed),
           :ok <- write_filesystem(directory, plan, rcon),
           :ok <- fit_world_layout(directory, plan.type) do
        insert(changeset, id, plan.major, directory, rcon)
      else
        {:error, reason} ->
          File.rm_rf(directory)
          {:error, {:provision_failed, failure_message(reason)}}
      end
    rescue
      e ->
        File.rm_rf(directory)
        {:error, {:provision_failed, Exception.message(e)}}
    end
  end

  defp rcon_password, do: :crypto.strong_rand_bytes(18) |> Base.url_encode64()

  defp seed_contents(_directory, %{kind: :blank}), do: :ok

  # The whole server is restored, plugins and mods included, so the archive is
  # extracted as-is (dropping its top folder) with the same tar the restore
  # uses, instead of through the import's category rules.
  defp seed_contents(directory, %{kind: :backup, archive_path: archive_path}) do
    args = ["-xzf", archive_path, "--strip-components=1", "-C", directory]

    case System.cmd("tar", args, stderr_to_stdout: true) do
      {_output, 0} -> :ok
      {output, _code} -> {:error, {:backup_extract_failed, output}}
    end
  end

  defp seed_contents(directory, %{kind: :import} = seed) do
    %{archive_path: archive_path, analysis: analysis, selected: selected} = seed

    level_name =
      Extractor.target_level_name(archive_path, analysis.root, selected, @default_level_name)

    case Extractor.extract_selection(
           archive_path,
           analysis.entries,
           selected,
           directory,
           analysis.root,
           level_name
         ) do
      {:ok, _imported_paths} -> :ok
      {:error, reason} -> {:error, {:import_extract_failed, reason}}
    end
  end

  defp write_filesystem(directory, plan, rcon) do
    File.cp!(plan.jar_path, Path.join(directory, "server.jar"))
    write_server_files(directory, plan.port, rcon, plan.properties)
  end

  @doc """
  Accepts the EULA in `directory` and writes `server.properties` with
  `properties`, the game port and Allay's RCON credentials. It builds on a
  `server.properties` already there (from a backup, an archive or a
  modpack), so the source's settings survive; these values always win.
  """
  @spec write_server_files(
          Path.t(),
          pos_integer(),
          %{port: pos_integer(), password: String.t()},
          map()
        ) :: :ok
  def write_server_files(directory, port, rcon, properties) do
    File.write!(Path.join(directory, "eula.txt"), "eula=true\n")

    properties_path = Path.join(directory, "server.properties")
    existing = if File.exists?(properties_path), do: File.read!(properties_path), else: ""

    content =
      properties
      |> Enum.sort()
      |> Enum.reduce(existing, fn {key, value}, raw -> Properties.put_key(raw, key, value) end)
      |> Properties.put_key("server-port", to_string(port))
      |> Properties.put_rcon(rcon.port, rcon.password)

    File.write!(properties_path, content)
  end

  defp fit_world_layout(directory, "vanilla"), do: WorldLayout.to_vanilla(directory)
  defp fit_world_layout(_directory, _type), do: :ok

  defp failure_message({:backup_extract_failed, output}),
    do: "Failed to extract the backup: #{String.trim(output)}"

  defp failure_message({:import_extract_failed, reason}),
    do: "Failed to extract the archive: #{inspect(reason)}"

  defp failure_message(reason), do: inspect(reason)

  defp discard_import_session({:ok, _server} = created, %{kind: :import, import_id: id}, opts) do
    Session.delete(id, opts)
    created
  end

  defp discard_import_session(result, _seed, _opts), do: result

  defp insert(changeset, id, major, directory, rcon) do
    server_changeset =
      changeset
      |> Ecto.Changeset.put_change(:id, id)
      |> Ecto.Changeset.put_change(:java_version, to_string(major))
      |> Ecto.Changeset.put_change(:directory, directory)
      |> Ecto.Changeset.put_change(:rcon_port, rcon.port)
      |> Ecto.Changeset.put_change(:rcon_password, rcon.password)

    transaction = fn ->
      with {:ok, server} <- insert_server(server_changeset),
           {:ok, _config} <- insert_backup_config(server.id) do
        server
      else
        {:error, step, reason} -> Repo.rollback({step, reason})
      end
    end

    case Repo.transaction(transaction) do
      {:ok, server} ->
        {:ok, server}

      {:error, {:server, changeset}} ->
        File.rm_rf(directory)
        remap_port_constraint(changeset)

      {:error, {_step, reason}} ->
        File.rm_rf(directory)
        {:error, {:provision_failed, inspect(reason)}}
    end
  end

  defp insert_server(changeset) do
    case Repo.insert(changeset) do
      {:ok, server} -> {:ok, server}
      {:error, reason} -> {:error, :server, reason}
    end
  end

  defp insert_backup_config(server_id) do
    case server_id |> backup_config_changeset() |> Repo.insert() do
      {:ok, config} -> {:ok, config}
      {:error, reason} -> {:error, :backup_config, reason}
    end
  end

  # A unique-constraint violation on port surfaces as a changeset error keyed
  # :port; translate it to the typed :port_in_use the FallbackController maps
  # to 409 PORT_IN_USE (distinct from a 400 VALIDATION_ERROR).
  defp remap_port_constraint(%Ecto.Changeset{errors: errors} = changeset) do
    case errors[:port] do
      {_msg, opts} ->
        if Keyword.get(opts, :constraint) == :unique,
          do: {:error, :port_in_use},
          else: {:error, changeset}

      _ ->
        {:error, changeset}
    end
  end

  defp backup_config_changeset(server_id) do
    Ecto.Changeset.cast(%BackupConfig{}, %{server_id: server_id}, [:server_id])
  end

  defp data_dir(opts) do
    Keyword.get(opts, :data_dir) || Application.fetch_env!(:allay, :data_dir)
  end
end
