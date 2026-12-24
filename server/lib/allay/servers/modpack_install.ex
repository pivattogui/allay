defmodule Allay.Servers.ModpackInstall do
  @moduledoc """
  Installs a modpack into a server created in the `installing` state. Runs in
  a task under `Allay.Servers.InstallSupervisor` holding the server's
  operation lock, so nothing else touches the server until it is done.

  The pack's configuration and files land first and the loader last, so no
  file in a pack can replace what the loader starts from; the port and RCON
  keys in `server.properties` are written at the very end. A failure leaves
  the server marked `failed` with the reason, and the pack file kept under
  `{data_dir}/modpacks/` for another attempt.
  """

  require Logger

  import Ecto.Query

  alias Allay.Accounts.Scope
  alias Allay.Minecraft.Download
  alias Allay.Minecraft.Loaders
  alias Allay.Minecraft.Modrinth
  alias Allay.Minecraft.Mrpack
  alias Allay.Repo
  alias Allay.Servers
  alias Allay.Servers.Files.PathSandbox
  alias Allay.Servers.InstallProgress
  alias Allay.Servers.JavaGate
  alias Allay.Servers.JavaRegistry
  alias Allay.Servers.OperationLock
  alias Allay.Servers.Provisioner
  alias Allay.Servers.Server

  @download_concurrency 6
  @file_timeout_ms 600_000
  @max_error_length 4_000
  @loader_names %{"fabric" => "Fabric", "forge" => "Forge", "neoforge" => "NeoForge"}

  @doc "Where a server's pack file waits until its install succeeds."
  def pack_path(server_id, data_dir), do: Path.join([data_dir, "modpacks", "#{server_id}.mrpack"])

  @doc """
  Starts installing `server`'s modpack in the background. `opts`:
  `:data_dir` and `:start_after_install` (start the server once installed).
  """
  def start(%Server{} = server, opts) do
    Task.Supervisor.start_child(Allay.Servers.InstallSupervisor, fn -> run(server, opts) end)
  end

  @doc "Installs `server`'s modpack in the calling process. Always returns `:ok`."
  def run(%Server{} = server, opts) do
    result =
      try do
        OperationLock.run(server.id, :install, fn -> install(server, opts) end)
      rescue
        error -> {:error, Exception.message(error)}
      catch
        kind, reason -> {:error, "Install stopped: #{inspect({kind, reason})}"}
      end

    case result do
      {:ok, installed} -> succeed(installed, opts)
      {:error, reason} -> fail(server, reason)
    end
  end

  defp install(server, opts) do
    data_dir = Keyword.fetch!(opts, :data_dir)

    with :ok <- empty_directory(server.directory),
         {:ok, pack_path} <- fetch_pack(server, data_dir),
         :ok <- report(server, :reading, "Reading the modpack"),
         {:ok, pack} <- Mrpack.read(pack_path),
         {:ok, major, java_bin} <- java_for(pack),
         :ok <- report(server, :overrides, "Copying the modpack's configuration"),
         :ok <- Mrpack.extract_overrides(pack_path, server.directory),
         :ok <- download_files(server, pack.files),
         :ok <- install_loader(server, pack, java_bin, data_dir),
         :ok <- report(server, :finishing, "Writing server.properties"),
         :ok <- write_server_files(server) do
      mark_installed(server, pack, major)
    end
  end

  # A retry starts from scratch; a new server's directory is empty anyway.
  defp empty_directory(directory) do
    with {:ok, entries} <- File.ls(directory) do
      Enum.each(entries, &File.rm_rf!(Path.join(directory, &1)))
    end
  end

  defp fetch_pack(%Server{modpack: %{"source" => "modrinth"} = modpack} = server, data_dir) do
    path = pack_path(server.id, data_dir)

    # A verified download is only ever renamed into place, so a file left by
    # an earlier attempt is complete.
    if File.exists?(path) do
      {:ok, path}
    else
      with {:ok, version} <- Modrinth.version(modpack["version_id"]),
           {:ok, file} <- primary_file(version),
           :ok <-
             report(server, :downloading, "Downloading the modpack (#{megabytes(file["size"])})"),
           :ok <- Download.fetch_verified(file["url"], path, {:sha512, file["hashes"]["sha512"]}) do
        {:ok, path}
      end
    end
  end

  defp fetch_pack(%Server{} = server, data_dir) do
    path = pack_path(server.id, data_dir)

    if File.exists?(path),
      do: {:ok, path},
      else:
        {:error,
         "The uploaded modpack file is gone. Delete this server and upload the pack again."}
  end

  defp primary_file(%{"files" => [_ | _] = files}),
    do: {:ok, Enum.find(files, hd(files), & &1["primary"])}

  defp primary_file(_version), do: {:error, "The modpack version has no file"}

  defp java_for(pack) do
    with {:ok, major} <- JavaGate.assert_available(pack.loader, pack.minecraft_version) do
      case JavaRegistry.find_available_compatible(major) do
        {_installed, java_bin} -> {:ok, major, java_bin}
        nil -> {:error, "No Java #{major} or newer is installed"}
      end
    end
  end

  defp download_files(_server, []), do: :ok

  defp download_files(server, files) do
    total = length(files)

    report(
      server,
      :files,
      "Downloading #{total} files (#{megabytes(total_size(files))})",
      0,
      total
    )

    files
    |> Task.async_stream(&download_file(server.directory, &1),
      max_concurrency: @download_concurrency,
      timeout: @file_timeout_ms,
      ordered: false
    )
    |> Enum.reduce_while(0, fn
      {:ok, :ok}, done ->
        report(server, :files, "Downloading #{total} files", done + 1, total)
        {:cont, done + 1}

      {:ok, {:error, reason}}, _done ->
        {:halt, {:error, reason}}

      {:exit, reason}, _done ->
        {:halt, {:error, "A download stopped: #{inspect(reason)}"}}
    end)
    |> case do
      {:error, _reason} = error -> error
      _done -> :ok
    end
  end

  defp download_file(directory, file) do
    case PathSandbox.resolve(directory, file.path) do
      {:ok, destination, _relative} ->
        Download.fetch_verified(file.url, destination, file.digest)

      {:error, :invalid_path} ->
        {:error, "The modpack lists a file outside the server folder: #{file.path}"}
    end
  end

  defp install_loader(server, pack, java_bin, data_dir) do
    name = Map.fetch!(@loader_names, pack.loader)
    report(server, :loader, "Installing #{name} #{pack.loader_version}")

    Loaders.install(
      pack.loader,
      pack.minecraft_version,
      pack.loader_version,
      server.directory,
      java_bin,
      data_dir: data_dir,
      on_output: &report(server, :loader, &1)
    )
  end

  defp write_server_files(server) do
    Provisioner.write_server_files(
      server.directory,
      server.port,
      %{port: server.rcon_port, password: server.rcon_password},
      %{}
    )
  end

  defp mark_installed(server, pack, major) do
    server
    |> Ecto.Changeset.change(
      type: pack.loader,
      version: pack.minecraft_version,
      loader_version: pack.loader_version,
      java_version: to_string(major),
      install_state: nil,
      install_error: nil
    )
    |> Repo.update()
    |> case do
      {:ok, installed} ->
        {:ok, installed}

      {:error, changeset} ->
        {:error, "Could not save the installed server: #{inspect(changeset.errors)}"}
    end
  end

  defp succeed(server, opts) do
    File.rm(pack_path(server.id, Keyword.fetch!(opts, :data_dir)))
    InstallProgress.report(server.id, %{state: :ready})

    if Keyword.get(opts, :start_after_install, false) do
      case Servers.start_server(Scope.system(), server.id) do
        {:ok, _status} ->
          :ok

        {:error, reason} ->
          Logger.warning(
            "Modpack server #{server.id} installed but did not start: #{inspect(reason)}"
          )
      end
    end

    :ok
  end

  defp fail(server, reason) do
    message = failure_message(reason)
    Logger.warning("Modpack install for #{server.id} failed: #{message}")

    Repo.update_all(
      from(s in Server, where: s.id == ^server.id),
      set: [
        install_state: "failed",
        install_error: message,
        updated_at: DateTime.utc_now(:second)
      ]
    )

    InstallProgress.report(server.id, %{state: :failed, error: message})
    :ok
  end

  defp failure_message({:operation_in_progress, operation}),
    do: "Another operation (#{operation}) was running on this server. Try the installation again."

  defp failure_message({_tag, message}) when is_binary(message), do: truncate(message)
  defp failure_message(message) when is_binary(message), do: truncate(message)
  defp failure_message(reason), do: truncate(inspect(reason))

  defp truncate(message), do: String.slice(message, 0, @max_error_length)

  defp report(server, phase, message, done \\ nil, total \\ nil) do
    InstallProgress.report(server.id, %{
      state: :installing,
      phase: phase,
      message: message,
      done: done,
      total: total
    })
  end

  defp total_size(files), do: files |> Enum.map(&(&1.size || 0)) |> Enum.sum()

  defp megabytes(nil), do: "unknown size"
  defp megabytes(bytes), do: "#{Float.round(bytes / 1_000_000, 1)} MB"
end
