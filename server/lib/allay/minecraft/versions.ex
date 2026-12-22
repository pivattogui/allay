defmodule Allay.Minecraft.Versions do
  @moduledoc """
  Mojang and PaperMC version APIs. The Java requirement for any version
  (including Paper) comes from the Mojang per-version metadata — there
  is no static version→Java table to maintain.
  """

  alias Allay.Minecraft.UserAgent

  @mojang_manifest_url "https://launchermeta.mojang.com/mc/game/version_manifest.json"
  @paper_api_base "https://fill.papermc.io/v3/projects/paper"
  # Only Paper is capped: Fill lists no channel per version, so every candidate
  # costs one build lookup. Mojang's manifest already holds every release.
  @paper_list_limit 20
  @paper_lookup_concurrency 8
  @paper_lookup_timeout_ms 15_000

  def available_versions(:vanilla) do
    with {:ok, manifest} <- get_json(@mojang_manifest_url) do
      {:ok,
       manifest["versions"]
       |> Enum.filter(&(&1["type"] == "release"))
       |> Enum.map(& &1["id"])}
    end
  end

  # Fill lists versions newest-first, but the newest ones often have only
  # ALPHA/BETA builds. Listing them would offer versions that cannot be
  # installed, so each candidate is checked for a STABLE build. The stream is
  # lazy: lookups stop once @paper_list_limit stable versions are found.
  def available_versions(:paper) do
    with {:ok, %{"versions" => entries}} <- get_json("#{@paper_api_base}/versions") do
      entries
      |> Enum.filter(&(&1["builds"] != []))
      |> Enum.map(&get_in(&1, ["version", "id"]))
      |> Task.async_stream(&{&1, latest_stable_paper_build(&1)},
        max_concurrency: @paper_lookup_concurrency,
        timeout: @paper_lookup_timeout_ms,
        on_timeout: :kill_task
      )
      |> Enum.reduce_while({:ok, []}, &collect_stable_version/2)
      |> case do
        {:ok, versions} -> {:ok, Enum.reverse(versions)}
        {:error, _} = error -> error
      end
    end
  end

  defp collect_stable_version({:ok, {version, {:ok, _build}}}, {:ok, versions}) do
    versions = [version | versions]

    if length(versions) == @paper_list_limit,
      do: {:halt, {:ok, versions}},
      else: {:cont, {:ok, versions}}
  end

  defp collect_stable_version({:ok, {_version, {:error, :no_stable_build}}}, acc),
    do: {:cont, acc}

  defp collect_stable_version({:ok, {_version, {:error, _} = error}}, _acc), do: {:halt, error}

  defp collect_stable_version({:exit, reason}, _acc),
    do: {:halt, {:error, "Paper build lookup failed: #{inspect(reason)}"}}

  def required_java_major(type, version) do
    with {:ok, manifest} <- get_json(@mojang_manifest_url) do
      try_candidates(manifest, manifest_candidates(type, version), nil)
    end
  end

  # Parity with the TS jar-manager: the error from the LAST tried
  # candidate is the one surfaced.
  defp try_candidates(_manifest, [], last_error), do: last_error

  defp try_candidates(manifest, [candidate | rest], _last_error) do
    case java_major_for(manifest, candidate) do
      {:ok, major} -> {:ok, major}
      {:error, _} = error -> try_candidates(manifest, rest, error)
    end
  end

  def download_spec(:vanilla, version) do
    with {:ok, manifest} <- get_json(@mojang_manifest_url),
         {:ok, entry} <- manifest_entry(manifest, version),
         {:ok, meta} <- get_json(entry["url"]),
         %{"url" => url} = server <- get_in(meta, ["downloads", "server"]) do
      {:ok, %{url: url, checksum: sha1_checksum(server["sha1"])}}
    else
      nil -> {:error, "No server download in Mojang metadata for #{version}"}
      %{} -> {:error, "No server download in Mojang metadata for #{version}"}
      {:error, _} = error -> error
    end
  end

  def download_spec(:paper, version) do
    case latest_stable_paper_build(version) do
      {:ok,
       %{
         "downloads" => %{
           "server:default" => %{"url" => url, "checksums" => %{"sha256" => sha256}}
         }
       }} ->
        {:ok, %{url: url, checksum: {:sha256, sha256}}}

      {:ok, _build} ->
        {:error, "No download found for Paper #{version}"}

      {:error, :no_stable_build} ->
        {:error, "No stable build found for Paper #{version}"}

      {:error, _} = error ->
        error
    end
  end

  defp sha1_checksum(nil), do: nil
  defp sha1_checksum(sha1), do: {:sha1, sha1}

  defp latest_stable_paper_build(version) do
    case get_json("#{@paper_api_base}/versions/#{version}/builds?channel=STABLE") do
      {:ok, [_ | _] = builds} -> {:ok, Enum.max_by(builds, & &1["id"])}
      {:ok, _} -> {:error, :no_stable_build}
      {:error, _} = error -> error
    end
  end

  defp manifest_candidates(:vanilla, version), do: [version]

  defp manifest_candidates(:paper, version),
    do: Enum.uniq([version, String.replace(version, ~r/-(pre|rc)\d+$/, "")])

  defp manifest_entry(manifest, version) do
    case Enum.find(manifest["versions"], &(&1["id"] == version)) do
      nil -> {:error, "Version #{version} not found in Mojang manifest"}
      entry -> {:ok, entry}
    end
  end

  defp java_major_for(manifest, version) do
    with {:ok, entry} <- manifest_entry(manifest, version),
         {:ok, meta} <- get_json(entry["url"]) do
      case get_in(meta, ["javaVersion", "majorVersion"]) do
        major when is_integer(major) -> {:ok, major}
        _ -> {:error, "Mojang manifest for #{version} has no javaVersion.majorVersion"}
      end
    end
  end

  defp get_json(url) do
    options = Application.get_env(:allay, :minecraft_req_options, [])

    request =
      Req.new(
        url: url,
        headers: [{"user-agent", UserAgent.value()}, {"accept", "application/json"}]
      )
      |> Req.merge(options)

    case Req.get(request) do
      {:ok, %{status: 200, body: body}} -> {:ok, body}
      {:ok, %{status: status}} -> {:error, "Request to #{url} failed with status #{status}"}
      {:error, exception} -> {:error, "Request to #{url} failed: #{Exception.message(exception)}"}
    end
  end
end
