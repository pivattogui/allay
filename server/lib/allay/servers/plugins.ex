defmodule Allay.Servers.Plugins do
  @moduledoc """
  Plugin management for Paper servers, reached through `Allay.Servers`.

  The jars in `plugins/` are the only record: nothing about them is
  persisted. Each jar is identified on Modrinth by its sha512, which also
  finds the newest version compatible with the server, so jars uploaded by
  hand are recognised and updated too. A disabled plugin is a jar renamed to
  `.jar.disabled`, which Paper does not load.

  Paper loads plugins while it starts, so a change made while the server
  runs applies on the next start; mutations report `needs_restart` then.
  """

  alias Allay.Accounts.Scope
  alias Allay.FileDigest
  alias Allay.Minecraft.Download
  alias Allay.Minecraft.Modrinth
  alias Allay.Minecraft.PluginDescriptor
  alias Allay.Runtime
  alias Allay.Servers
  alias Allay.Servers.Files.PathSandbox
  alias Allay.Servers.OperationLock
  alias Allay.Servers.Server

  @plugins_dir "plugins"
  @disabled_suffix ".disabled"
  # Paper runs plugins written for Bukkit and Spigot as well as its own API.
  # Purpur- and Folia-only plugins rely on APIs Paper does not have.
  @loaders ~w(paper spigot bukkit)
  @search_page_size 20
  @active_states [:starting, :running]

  @doc """
  Lists the server's plugin jars. Each entry carries the name and version
  from its descriptor, the Modrinth project it belongs to and a newer
  compatible version, when there is one. Modrinth being unreachable leaves
  those two empty and `catalog_available` false instead of failing.
  """
  def list(%Scope{} = scope, server_id) do
    with {:ok, server} <- fetch_paper_server(scope, server_id),
         {:ok, jars} <- installed_jars(server) do
      {catalog, catalog_available?} = identify(jars, server.version)

      plugins =
        jars
        |> Enum.map(&plugin_entry(&1, catalog))
        |> Enum.sort_by(&String.downcase(&1.name))

      {:ok, %{plugins: plugins, catalog_available: catalog_available?}}
    end
  end

  @doc """
  Searches Modrinth for plugins that run on the server's Paper version. An
  empty query lists the most downloaded ones.
  """
  def search(%Scope{} = scope, server_id, query, offset) do
    with {:ok, server} <- fetch_paper_server(scope, server_id),
         {:ok, body} <- search_catalog(query, server.version, offset) do
      {:ok,
       %{
         hits: Enum.map(body["hits"], &search_hit/1),
         total: body["total_hits"],
         offset: body["offset"]
       }}
    end
  end

  @doc """
  Installs the newest version of a Modrinth project that runs on the server,
  with the projects it requires that are not installed yet. Jars of the same
  project already in `plugins/` are replaced.
  """
  def install(%Scope{} = scope, server_id, project_id) do
    OperationLock.run(server_id, :plugins, fn ->
      with {:ok, server} <- fetch_paper_server(scope, server_id),
           {:ok, jars} <- installed_jars(server),
           {:ok, jars_by_project} <- jars_by_project(jars),
           {:ok, root} <- compatible_version(project_id, server.version),
           {:ok, filenames} <- install_with_dependencies(server, root, jars_by_project, true) do
        {:ok, %{installed: filenames, needs_restart: active?(server.id)}}
      end
    end)
  end

  @doc """
  Replaces a jar with the newest compatible version of its Modrinth project,
  installing any project that version newly requires. A disabled plugin
  stays disabled.
  """
  def update(%Scope{} = scope, server_id, filename) do
    OperationLock.run(server_id, :plugins, fn ->
      with {:ok, server} <- fetch_paper_server(scope, server_id),
           {:ok, jar} <- fetch_jar(server, filename),
           {:ok, latest} <- newer_version_for(with_digest(jar), server.version),
           {:ok, jars} <- installed_jars(server),
           {:ok, jars_by_project} <- jars_by_project(jars),
           {:ok, filenames} <-
             install_with_dependencies(server, latest, jars_by_project, jar.enabled) do
        {:ok, %{installed: filenames, needs_restart: active?(server.id)}}
      end
    end)
  end

  @doc "Enables or disables a plugin by renaming its jar."
  def set_enabled(%Scope{} = scope, server_id, filename, enabled?) when is_boolean(enabled?) do
    OperationLock.run(server_id, :plugins, fn ->
      with {:ok, server} <- fetch_paper_server(scope, server_id),
           {:ok, jar} <- fetch_jar(server, filename),
           {:ok, renamed} <- rename_for_state(server, jar, enabled?) do
        {:ok, %{filename: renamed, needs_restart: active?(server.id)}}
      end
    end)
  end

  @doc "Deletes a plugin jar. The plugin's data folder is kept."
  def remove(%Scope{} = scope, server_id, filename) do
    OperationLock.run(server_id, :plugins, fn ->
      with {:ok, server} <- fetch_paper_server(scope, server_id),
           {:ok, jar} <- fetch_jar(server, filename),
           :ok <- delete_jar(jar) do
        {:ok, %{needs_restart: active?(server.id)}}
      end
    end)
  end

  defp fetch_paper_server(scope, server_id) do
    case Servers.get_server(scope, server_id) do
      {:ok, %Server{type: "paper"} = server} -> {:ok, server}
      {:ok, %Server{}} -> {:error, :plugins_unsupported}
      {:error, :not_found} -> {:error, :server_not_found}
    end
  end

  defp active?(server_id), do: Runtime.status(server_id).state in @active_states

  # ── Installed jars ─────────────────────────────────────────────────────────

  defp installed_jars(%Server{directory: directory}) do
    with {:ok, plugins_dir, _relative} <- PathSandbox.resolve(directory, @plugins_dir) do
      case File.ls(plugins_dir) do
        {:ok, names} ->
          {:ok, names |> Enum.filter(&plugin_filename?/1) |> jars_at(plugins_dir)}

        {:error, _reason} ->
          {:ok, []}
      end
    end
  end

  defp jars_at(names, plugins_dir) do
    for name <- names,
        path = Path.join(plugins_dir, name),
        {:ok, %File.Stat{type: :regular, size: size}} <- [File.lstat(path)] do
      name |> jar(path, size) |> with_digest()
    end
  end

  defp fetch_jar(%Server{directory: directory}, filename) do
    with true <- plugin_filename?(filename),
         {:ok, path, _relative} <-
           PathSandbox.resolve(directory, Path.join(@plugins_dir, filename)),
         {:ok, %File.Stat{type: :regular, size: size}} <- File.lstat(path) do
      {:ok, jar(filename, path, size)}
    else
      false -> {:error, :invalid_plugin_filename}
      {:error, :invalid_path} -> {:error, :invalid_plugin_filename}
      _missing_or_not_a_file -> {:error, :plugin_not_found}
    end
  end

  defp jar(filename, path, size) do
    %{filename: filename, path: path, size: size, enabled: String.ends_with?(filename, ".jar")}
  end

  defp with_digest(jar), do: Map.put(jar, :sha512, FileDigest.hex(jar.path, :sha512))

  defp plugin_filename?(filename) when is_binary(filename) do
    not String.contains?(filename, ["/", "\\", <<0>>]) and
      not String.starts_with?(filename, ".") and
      (String.ends_with?(filename, ".jar") or
         String.ends_with?(filename, ".jar" <> @disabled_suffix))
  end

  defp plugin_filename?(_filename), do: false

  defp target_filename(filename, true = _enabled?), do: filename
  defp target_filename(filename, false), do: filename <> @disabled_suffix

  defp rename_for_state(_server, %{enabled: enabled?} = jar, enabled?), do: {:ok, jar.filename}

  defp rename_for_state(server, jar, enabled?) do
    base = String.replace_suffix(jar.filename, @disabled_suffix, "")
    renamed = target_filename(base, enabled?)
    destination = Path.join([server.directory, @plugins_dir, renamed])

    cond do
      File.exists?(destination) -> {:error, :plugin_file_exists}
      File.rename(jar.path, destination) == :ok -> {:ok, renamed}
      true -> {:error, :plugin_write_failed}
    end
  end

  defp delete_jar(jar) do
    case File.rm(jar.path) do
      :ok -> :ok
      {:error, _reason} -> {:error, :plugin_write_failed}
    end
  end

  # ── Modrinth identity ──────────────────────────────────────────────────────

  @empty_catalog %{current: %{}, latest: %{}, projects: %{}}

  defp identify([], _game_version), do: {@empty_catalog, true}

  defp identify(jars, game_version) do
    with {:ok, current} <- Modrinth.versions_from_hashes(Enum.map(jars, & &1.sha512), "sha512"),
         {:ok, latest} <-
           Modrinth.latest_versions_from_hashes(
             Map.keys(current),
             "sha512",
             @loaders,
             [game_version]
           ),
         {:ok, projects} <- current |> project_ids() |> Modrinth.projects() do
      {%{current: current, latest: latest, projects: Map.new(projects, &{&1["id"], &1})}, true}
    else
      {:error, _reason} -> {@empty_catalog, false}
    end
  end

  defp project_ids(versions_by_hash) do
    versions_by_hash |> Map.values() |> Enum.map(& &1["project_id"]) |> Enum.uniq()
  end

  defp plugin_entry(jar, catalog) do
    current = catalog.current[jar.sha512]
    project = current && catalog.projects[current["project_id"]]
    descriptor = PluginDescriptor.read(jar.path)

    %{
      filename: jar.filename,
      enabled: jar.enabled,
      size_bytes: jar.size,
      name: (project && project["title"]) || descriptor.name || base_name(jar.filename),
      version: descriptor.version || (current && current["version_number"]),
      project: project && project_summary(project),
      update: current && newer(current, catalog.latest[jar.sha512])
    }
  end

  defp base_name(filename) do
    filename |> String.replace_suffix(@disabled_suffix, "") |> String.replace_suffix(".jar", "")
  end

  defp project_summary(project) do
    %{
      id: project["id"],
      slug: project["slug"],
      title: project["title"],
      icon_url: project["icon_url"]
    }
  end

  defp newer_version_for(jar, game_version) do
    with {:ok, current} <- catalog_version(jar),
         {:ok, latest_by_hash} <-
           Modrinth.latest_versions_from_hashes([jar.sha512], "sha512", @loaders, [game_version]) do
      latest = latest_by_hash[jar.sha512]
      if newer(current, latest), do: {:ok, latest}, else: {:error, :plugin_up_to_date}
    else
      {:error, :plugin_not_in_catalog} = error -> error
      {:error, reason} -> {:error, {:catalog_unavailable, catalog_error(reason)}}
    end
  end

  defp catalog_version(jar) do
    case Modrinth.versions_from_hashes([jar.sha512], "sha512") do
      {:ok, %{} = versions} when is_map_key(versions, jar.sha512) -> {:ok, versions[jar.sha512]}
      {:ok, _unknown} -> {:error, :plugin_not_in_catalog}
      {:error, _reason} = error -> error
    end
  end

  # The update endpoint returns the newest version for the server's game
  # version, which can be older than a beta the user installed on purpose.
  defp newer(%{"id" => id}, %{"id" => id}), do: nil

  defp newer(current, %{} = latest) do
    if DateTime.compare(published_at(latest), published_at(current)) == :gt,
      do: %{version_id: latest["id"], version_number: latest["version_number"]}
  end

  defp newer(_current, nil), do: nil

  defp published_at(%{"date_published" => iso8601}) do
    case DateTime.from_iso8601(iso8601) do
      {:ok, datetime, _offset} -> datetime
      {:error, _reason} -> ~U[1970-01-01 00:00:00Z]
    end
  end

  # ── Catalogue ──────────────────────────────────────────────────────────────

  defp search_catalog(query, game_version, offset) do
    facets = [
      ["project_type:plugin"],
      Enum.map(@loaders, &"categories:#{&1}"),
      ["versions:#{game_version}"]
    ]

    # Without a query, relevance ranks arbitrarily; popularity is the useful
    # default for browsing.
    index = if String.trim(query) == "", do: "downloads", else: "relevance"

    case Modrinth.search(query, facets, index: index, limit: @search_page_size, offset: offset) do
      {:ok, body} -> {:ok, body}
      {:error, reason} -> {:error, {:catalog_unavailable, catalog_error(reason)}}
    end
  end

  defp search_hit(hit) do
    %{
      project_id: hit["project_id"],
      slug: hit["slug"],
      title: hit["title"],
      description: hit["description"],
      author: hit["author"],
      icon_url: hit["icon_url"],
      downloads: hit["downloads"]
    }
  end

  defp jars_by_project(jars) do
    case Modrinth.versions_from_hashes(Enum.map(jars, & &1.sha512), "sha512") do
      {:ok, versions} ->
        {:ok,
         jars
         |> Enum.filter(&Map.has_key?(versions, &1.sha512))
         |> Enum.group_by(&versions[&1.sha512]["project_id"])}

      {:error, reason} ->
        {:error, {:catalog_unavailable, catalog_error(reason)}}
    end
  end

  defp compatible_version(project_id, game_version) do
    case Modrinth.project_versions(project_id, @loaders, [game_version]) do
      {:ok, [_ | _] = versions} -> {:ok, preferred_version(versions)}
      {:ok, []} -> {:error, {:no_compatible_version, project_id}}
      {:error, :not_found} -> {:error, :plugin_project_not_found}
      {:error, reason} -> {:error, {:catalog_unavailable, catalog_error(reason)}}
    end
  end

  # A release wins over a newer beta or alpha; a project with no release
  # still installs its newest build.
  defp preferred_version(versions) do
    newest_first = Enum.sort_by(versions, &published_at/1, {:desc, DateTime})
    Enum.find(newest_first, &(&1["version_type"] == "release")) || hd(newest_first)
  end

  # Breadth-first over required dependencies. A project that is installed or
  # already planned is skipped, which also ends dependency cycles.
  defp plan_install(root, game_version, installed_project_ids) do
    seen = MapSet.new([root["project_id"] | installed_project_ids])
    plan_dependencies([root], game_version, seen, [])
  end

  defp plan_dependencies([], _game_version, _seen, planned), do: {:ok, Enum.reverse(planned)}

  defp plan_dependencies([version | queue], game_version, seen, planned) do
    with {:ok, dependencies, seen} <- required_dependencies(version, game_version, seen) do
      plan_dependencies(queue ++ dependencies, game_version, seen, [version | planned])
    end
  end

  defp required_dependencies(version, game_version, seen) do
    version
    |> Map.get("dependencies", [])
    |> Enum.filter(&(&1["dependency_type"] == "required"))
    |> Enum.reduce_while({:ok, [], seen}, fn dependency, {:ok, planned, seen} ->
      case dependency_version(dependency, game_version, seen) do
        :skip ->
          {:cont, {:ok, planned, seen}}

        {:ok, resolved} ->
          {:cont, {:ok, planned ++ [resolved], MapSet.put(seen, resolved["project_id"])}}

        {:error, _reason} = error ->
          {:halt, error}
      end
    end)
  end

  defp dependency_version(%{"project_id" => project_id} = dependency, game_version, seen)
       when is_binary(project_id) do
    if MapSet.member?(seen, project_id),
      do: :skip,
      else: compatible_or_pinned(project_id, dependency["version_id"], game_version)
  end

  defp dependency_version(%{"version_id" => version_id}, _game_version, seen)
       when is_binary(version_id) do
    with {:ok, version} <- pinned_version(version_id) do
      if MapSet.member?(seen, version["project_id"]), do: :skip, else: {:ok, version}
    end
  end

  # A dependency known only by file name lives outside Modrinth.
  defp dependency_version(_dependency, _game_version, _seen), do: :skip

  # The newest version for the server's game version wins over the pinned one,
  # which may target another game version; the pin is the fallback.
  defp compatible_or_pinned(project_id, pinned_version_id, game_version) do
    case compatible_version(project_id, game_version) do
      {:error, {:no_compatible_version, _project_id}} when is_binary(pinned_version_id) ->
        pinned_version(pinned_version_id)

      result ->
        result
    end
  end

  defp pinned_version(version_id) do
    case Modrinth.version(version_id) do
      {:ok, version} -> {:ok, version}
      {:error, reason} -> {:error, {:catalog_unavailable, catalog_error(reason)}}
    end
  end

  # The requested project lands enabled or disabled as asked; the projects it
  # requires always land enabled, since it cannot load without them.
  defp install_with_dependencies(server, root, jars_by_project, root_enabled?) do
    with {:ok, [root | dependencies]} <-
           plan_install(root, server.version, Map.keys(jars_by_project)) do
      planned = [{root, root_enabled?} | Enum.map(dependencies, &{&1, true})]
      install_planned(server, planned, jars_by_project)
    end
  end

  defp install_planned(server, planned, jars_by_project) do
    Enum.reduce_while(planned, {:ok, []}, fn {version, enabled?}, {:ok, installed} ->
      case install_version(server, version, enabled?, jars_by_project) do
        {:ok, filename} -> {:cont, {:ok, installed ++ [filename]}}
        {:error, _reason} = error -> {:halt, error}
      end
    end)
  end

  # Jars of the same project are replaced once the new one is in place.
  defp install_version(server, version, enabled?, jars_by_project) do
    with {:ok, file} <- primary_file(version),
         target = target_filename(file["filename"], enabled?),
         :ok <- download(server, file, target) do
      for jar <- Map.get(jars_by_project, version["project_id"], []), jar.filename != target do
        File.rm(jar.path)
      end

      {:ok, target}
    end
  end

  defp primary_file(%{"files" => [_ | _] = files}) do
    {:ok, Enum.find(files, hd(files), & &1["primary"])}
  end

  defp primary_file(_version), do: {:error, {:download_failed, "The version has no files"}}

  defp download(server, file, target) do
    with true <- plugin_filename?(target),
         {:ok, destination, _relative} <-
           PathSandbox.resolve(server.directory, Path.join(@plugins_dir, target)),
         {:ok, digest} <- published_digest(file),
         :ok <- Download.fetch_verified(file["url"], destination, digest) do
      :ok
    else
      false -> {:error, :invalid_plugin_filename}
      {:error, :invalid_path} -> {:error, :invalid_plugin_filename}
      {:error, message} when is_binary(message) -> {:error, {:download_failed, message}}
    end
  end

  defp published_digest(%{"hashes" => %{"sha512" => sha512}}), do: {:ok, {:sha512, sha512}}
  defp published_digest(%{"hashes" => %{"sha1" => sha1}}), do: {:ok, {:sha1, sha1}}
  defp published_digest(_file), do: {:error, "The file has no published hash"}

  defp catalog_error(:not_found), do: "Modrinth answered with status 404"
  defp catalog_error(message) when is_binary(message), do: message
end
