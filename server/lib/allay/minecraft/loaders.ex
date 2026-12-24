defmodule Allay.Minecraft.Loaders do
  @moduledoc """
  Installs a mod loader's server into a directory and says how to start it.

    * Fabric publishes a ready server launcher on Fabric Meta. It is saved as
      `server.jar` and downloads the Minecraft server and its libraries on
      the first start.
    * Forge and NeoForge publish an installer that runs with Java
      (`--installServer`) and downloads everything up front. From Minecraft
      1.17 they start through `@libraries/.../unix_args.txt` rather than a
      jar; before that the installer leaves `forge-<version>.jar`, which
      becomes `server.jar` so backups and restores treat it like any other.

  Installers are cached in `{data_dir}/jars/` and checked against the sha1
  their Maven repository publishes. Fabric Meta publishes no checksum.
  """

  alias Allay.Minecraft.JarCache
  alias Allay.Minecraft.UserAgent

  @fabric_meta "https://meta.fabricmc.net/v2"
  @forge_maven "https://maven.minecraftforge.net"
  @neoforge_maven "https://maven.neoforged.net/releases"
  @installer_timeout_ms 600_000
  @output_tail_lines 20
  # Forge 1.17 moved the server launch to an args file.
  @args_file_since [1, 17]

  @type loader :: String.t()
  @type launch :: {:jar, String.t()} | {:args_file, String.t()}

  @doc """
  How to start a server of `type`. Vanilla, Paper and Fabric run
  `server.jar`; Forge and NeoForge use the args file their installer wrote.
  """
  @spec launch_target(String.t(), String.t(), String.t() | nil) :: launch()
  def launch_target("forge", mc_version, forge_version) do
    if args_file_era?(mc_version),
      do: {:args_file, args_file(forge_artifact(mc_version, forge_version))},
      else: {:jar, "server.jar"}
  end

  def launch_target("neoforge", mc_version, neoforge_version) do
    {:args_file, args_file(neoforge_artifact(mc_version, neoforge_version))}
  end

  def launch_target(_type, _mc_version, _loader_version), do: {:jar, "server.jar"}

  @doc """
  Installs `loader` (`"fabric"`, `"forge"` or `"neoforge"`) at
  `loader_version` for `mc_version` into `directory`. Forge and NeoForge run
  their installer with `java_bin`.

  `opts`: `:data_dir` (installer cache), `:on_output` (called with each line
  the installer prints) and `:installer_timeout_ms`.
  """
  @spec install(loader(), String.t(), String.t(), Path.t(), String.t() | nil, keyword()) ::
          :ok | {:error, String.t()}
  def install(loader, mc_version, loader_version, directory, java_bin, opts \\ [])

  def install("fabric", mc_version, loader_version, directory, _java_bin, opts) do
    with {:ok, installer_version} <- fabric_installer_version(),
         {:ok, launcher} <-
           JarCache.fetch(
             "fabric",
             "#{mc_version}-#{loader_version}-#{installer_version}",
             %{
               url: fabric_launcher_url(mc_version, loader_version, installer_version),
               checksum: nil
             },
             Keyword.take(opts, [:data_dir])
           ) do
      copy(launcher, Path.join(directory, "server.jar"))
    end
  end

  def install(loader, mc_version, loader_version, directory, java_bin, opts)
      when loader in ["forge", "neoforge"] do
    artifact = artifact(loader, mc_version, loader_version)

    with {:ok, installer} <- fetch_installer(loader, artifact, opts),
         :ok <- run_installer(java_bin, installer, directory, opts),
         :ok <- remove_installer_log(installer, directory) do
      settle_launch(loader, mc_version, loader_version, directory)
    end
  end

  def install(loader, _mc_version, _loader_version, _directory, _java_bin, _opts),
    do: {:error, "Allay cannot install the #{loader} loader"}

  # ── Maven coordinates ──────────────────────────────────────────────────────

  defp artifact("forge", mc_version, version), do: forge_artifact(mc_version, version)
  defp artifact("neoforge", mc_version, version), do: neoforge_artifact(mc_version, version)

  # Modpacks give the Forge version alone ("47.2.0"); Maven versions it as
  # "<minecraft>-<forge>".
  defp forge_artifact(mc_version, forge_version) do
    version = "#{mc_version}-#{String.replace_prefix(forge_version, mc_version <> "-", "")}"
    %{repository: @forge_maven, path: "net/minecraftforge/forge", name: "forge", version: version}
  end

  # NeoForge's first release, for 1.20.1, kept Forge's artifact name and
  # version scheme; later ones are versioned on their own.
  defp neoforge_artifact("1.20.1" = mc_version, version) do
    %{
      repository: @neoforge_maven,
      path: "net/neoforged/forge",
      name: "forge",
      version: "#{mc_version}-#{String.replace_prefix(version, mc_version <> "-", "")}"
    }
  end

  defp neoforge_artifact(_mc_version, version) do
    %{
      repository: @neoforge_maven,
      path: "net/neoforged/neoforge",
      name: "neoforge",
      version: version
    }
  end

  defp args_file(%{path: path, version: version}),
    do: "libraries/#{path}/#{version}/unix_args.txt"

  defp installer_url(%{repository: repository, path: path, name: name, version: version}),
    do: "#{repository}/#{path}/#{version}/#{name}-#{version}-installer.jar"

  defp args_file_era?(mc_version), do: version_segments(mc_version) >= @args_file_since

  defp version_segments(version) do
    version
    |> String.split(~r/[^0-9.]/, parts: 2)
    |> hd()
    |> String.split(".", trim: true)
    |> Enum.map(&String.to_integer/1)
  end

  # ── Installers ─────────────────────────────────────────────────────────────

  # Cached per loader: Forge and NeoForge both number their 1.20.1 builds 47.x.
  defp fetch_installer(loader, artifact, opts) do
    url = installer_url(artifact)

    with {:ok, sha1_file} <- get_text(url <> ".sha1") do
      JarCache.fetch(
        "#{loader}-installer",
        artifact.version,
        %{url: url, checksum: {:sha1, sha1_file |> String.split() |> hd()}},
        Keyword.take(opts, [:data_dir])
      )
    end
  end

  # The installer downloads libraries for minutes on a slow link, so it gets
  # a long budget and is killed, not abandoned, when it runs out.
  defp run_installer(nil, _installer, _directory, _opts),
    do: {:error, "No Java runtime to run the loader installer with"}

  defp run_installer(java_bin, installer, directory, opts) do
    port =
      Port.open({:spawn_executable, java_bin}, [
        :binary,
        :exit_status,
        :stderr_to_stdout,
        {:line, 4096},
        {:cd, directory},
        {:args, ["-jar", installer, "--installServer"]}
      ])

    os_pid =
      case Port.info(port, :os_pid) do
        {:os_pid, pid} -> pid
        nil -> nil
      end

    deadline = System.monotonic_time(:millisecond) + installer_timeout(opts)

    await_installer(
      port,
      os_pid,
      deadline,
      Keyword.get(opts, :on_output, fn _line -> :ok end),
      []
    )
  rescue
    error in ErlangError ->
      {:error, "Could not run #{java_bin}: #{Exception.message(error)}"}
  end

  defp await_installer(port, os_pid, deadline, on_output, tail) do
    remaining = max(deadline - System.monotonic_time(:millisecond), 0)

    receive do
      {^port, {:data, {:eol, line}}} ->
        on_output.(line)
        tail = Enum.take([line | tail], @output_tail_lines)
        await_installer(port, os_pid, deadline, on_output, tail)

      {^port, {:data, {:noeol, _partial}}} ->
        await_installer(port, os_pid, deadline, on_output, tail)

      {^port, {:exit_status, 0}} ->
        :ok

      {^port, {:exit_status, status}} ->
        {:error, "The installer exited with status #{status}:\n" <> output(tail)}
    after
      remaining ->
        if os_pid, do: System.cmd("kill", ["-KILL", to_string(os_pid)], stderr_to_stdout: true)
        {:error, "The installer did not finish in time:\n" <> output(tail)}
    end
  end

  defp output(tail), do: tail |> Enum.reverse() |> Enum.join("\n")

  defp installer_timeout(opts) do
    Keyword.get(opts, :installer_timeout_ms) ||
      Application.get_env(:allay, :loader_installer_timeout_ms, @installer_timeout_ms)
  end

  # The installer logs to "<its file name>.log" in the directory it ran in.
  defp remove_installer_log(installer, directory) do
    File.rm(Path.join(directory, Path.basename(installer) <> ".log"))
    :ok
  end

  defp settle_launch(loader, mc_version, loader_version, directory) do
    case launch_target(loader, mc_version, loader_version) do
      {:args_file, path} ->
        if File.regular?(Path.join(directory, path)),
          do: :ok,
          else: {:error, "The installer did not write #{path}"}

      {:jar, "server.jar"} ->
        rename_forge_jar(directory)
    end
  end

  defp rename_forge_jar(directory) do
    candidates =
      directory
      |> File.ls!()
      |> Enum.filter(&(String.starts_with?(&1, "forge-") and String.ends_with?(&1, ".jar")))
      |> Enum.reject(&String.ends_with?(&1, "-installer.jar"))

    case candidates do
      [jar] -> File.rename(Path.join(directory, jar), Path.join(directory, "server.jar"))
      [] -> {:error, "The installer did not write a forge-*.jar"}
      many -> {:error, "The installer wrote several Forge jars: #{Enum.join(many, ", ")}"}
    end
  end

  # ── Fabric ─────────────────────────────────────────────────────────────────

  defp fabric_installer_version do
    with {:ok, installers} <- get_json("#{@fabric_meta}/versions/installer") do
      case Enum.find(installers, & &1["stable"]) do
        %{"version" => version} -> {:ok, version}
        nil -> {:error, "Fabric Meta lists no stable installer"}
      end
    end
  end

  defp fabric_launcher_url(mc_version, loader_version, installer_version) do
    segments = Enum.map([mc_version, loader_version, installer_version], &URI.encode_www_form/1)
    "#{@fabric_meta}/versions/loader/#{Enum.join(segments, "/")}/server/jar"
  end

  defp copy(source, destination) do
    case File.cp(source, destination) do
      :ok -> :ok
      {:error, reason} -> {:error, "Could not copy #{source}: #{:file.format_error(reason)}"}
    end
  end

  # ── HTTP ───────────────────────────────────────────────────────────────────

  defp get_json(url), do: get(url, [{"accept", "application/json"}], true)
  defp get_text(url), do: get(url, [], false)

  defp get(url, headers, decode_body?) do
    request =
      Req.new(
        url: url,
        headers: [{"user-agent", UserAgent.value()} | headers],
        decode_body: decode_body?
      )
      |> Req.merge(Application.get_env(:allay, :minecraft_req_options, []))

    case Req.get(request) do
      {:ok, %{status: 200, body: body}} -> {:ok, body}
      {:ok, %{status: status}} -> {:error, "Request to #{url} failed with status #{status}"}
      {:error, exception} -> {:error, "Request to #{url} failed: #{Exception.message(exception)}"}
    end
  end
end
