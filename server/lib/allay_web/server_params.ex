defmodule AllayWeb.ServerParams do
  @moduledoc """
  Translates the camelCase request bodies the React client sends into the
  snake_case attribute keys the `Allay.Servers` changesets cast. Only known
  server attributes are mapped; unknown keys are dropped so the changesets
  never see client-controlled extras.
  """

  @field_map %{
    "name" => :name,
    "type" => :type,
    "version" => :version,
    "port" => :port,
    "ramMinMb" => :ram_min_mb,
    "ramMaxMb" => :ram_max_mb,
    "autoStart" => :auto_start,
    "autoRestart" => :auto_restart,
    "jvmArgs" => :jvm_args,
    "javaPath" => :java_path,
    "restartLimit" => :restart_limit,
    "restartSchedule" => :restart_schedule,
    "eulaAccepted" => :eula_accepted,
    "startAfterInstall" => :start_after_install
  }

  @property_field_map %{
    "levelSeed" => :level_seed,
    "levelType" => :level_type,
    "generateStructures" => :generate_structures,
    "hardcore" => :hardcore,
    "gamemode" => :gamemode,
    "difficulty" => :difficulty,
    "motd" => :motd,
    "maxPlayers" => :max_players,
    "onlineMode" => :online_mode,
    "whiteList" => :white_list,
    "viewDistance" => :view_distance,
    "simulationDistance" => :simulation_distance
  }

  @doc """
  Maps a create request's `source` to the provisioning source: `:blank` when
  absent, `{:backup, id}`, `{:import, id, selection}` or `{:modpack, pack}`.
  Returns `:error` for any other shape.
  """
  def to_source(%{"source" => %{"kind" => "backup", "backupId" => id}}) when is_binary(id),
    do: {:ok, {:backup, id}}

  def to_source(%{"source" => %{"kind" => "import", "importId" => id} = source})
      when is_binary(id),
      do: {:ok, {:import, id, Map.get(source, "selection", %{})}}

  def to_source(%{
        "source" => %{"kind" => "modpack", "projectId" => project_id, "versionId" => version_id}
      })
      when is_binary(project_id) and is_binary(version_id),
      do: {:ok, {:modpack, {:modrinth, project_id, version_id}}}

  def to_source(%{"source" => %{"kind" => "modpack-upload", "importId" => id}})
      when is_binary(id),
      do: {:ok, {:modpack, {:upload, id}}}

  def to_source(%{"source" => %{"kind" => "blank"}}), do: {:ok, :blank}
  def to_source(%{"source" => _other}), do: :error
  def to_source(_params), do: {:ok, :blank}

  @doc "Maps a create request's camelCase `properties` to initial-property attrs."
  def to_initial_properties(%{"properties" => properties}) when is_map(properties) do
    map_fields(properties, @property_field_map)
  end

  def to_initial_properties(_params), do: %{}

  @doc "Maps a camelCase string-keyed params map to snake_case atom-keyed attrs."
  def to_attrs(params) when is_map(params), do: map_fields(params, @field_map)

  defp map_fields(params, field_map) do
    Enum.reduce(field_map, %{}, fn {wire_key, attr_key}, acc ->
      case Map.fetch(params, wire_key) do
        {:ok, value} -> Map.put(acc, attr_key, value)
        :error -> acc
      end
    end)
  end
end
