defmodule Allay.Servers.InitialProperties do
  @moduledoc """
  The `server.properties` values a user may set while creating a server,
  before the first start generates the world. Only the keys below are
  accepted; validated values are returned as `server.properties` key/value
  strings.

  `pvp` is left out on purpose: Minecraft replaced the property with a game
  rule in 25w35a (1.21.9), so current versions would ignore it.

  `level-type` takes the world preset ids Minecraft accepts since 22w11a
  (1.19) and is written with its `minecraft:` namespace; the client only
  offers it for those versions. Ranges follow
  https://minecraft.wiki/w/Server.properties.
  """

  import Ecto.Changeset

  @property_keys %{
    level_seed: "level-seed",
    level_type: "level-type",
    generate_structures: "generate-structures",
    hardcore: "hardcore",
    gamemode: "gamemode",
    difficulty: "difficulty",
    motd: "motd",
    max_players: "max-players",
    online_mode: "online-mode",
    white_list: "white-list",
    view_distance: "view-distance",
    simulation_distance: "simulation-distance"
  }

  @types %{
    level_seed: :string,
    level_type: :string,
    generate_structures: :boolean,
    hardcore: :boolean,
    gamemode: :string,
    difficulty: :string,
    motd: :string,
    max_players: :integer,
    online_mode: :boolean,
    white_list: :boolean,
    view_distance: :integer,
    simulation_distance: :integer
  }

  @level_types ~w(normal flat large_biomes amplified)
  @gamemodes ~w(survival creative adventure spectator)
  @difficulties ~w(peaceful easy normal hard)

  # The wiki warns that a MOTD over 59 characters may break the server list.
  @motd_max_length 59

  @doc """
  Validates `attrs` (atom keys as in `@types`; unknown keys are ignored).
  Returns `{:ok, %{"server.properties key" => "value"}}` with only the keys
  given, or `{:error, changeset}`.
  """
  @spec validate(map()) :: {:ok, %{String.t() => String.t()}} | {:error, Ecto.Changeset.t()}
  def validate(attrs) when is_map(attrs) do
    {%{}, @types}
    |> cast(attrs, Map.keys(@types), empty_values: [])
    |> validate_single_line([:level_seed, :motd])
    |> validate_inclusion(:level_type, @level_types)
    |> validate_inclusion(:gamemode, @gamemodes)
    |> validate_inclusion(:difficulty, @difficulties)
    |> validate_length(:motd, max: @motd_max_length)
    |> validate_number(:max_players, greater_than_or_equal_to: 1, less_than_or_equal_to: 1000)
    |> validate_number(:view_distance, greater_than_or_equal_to: 3, less_than_or_equal_to: 32)
    |> validate_number(:simulation_distance,
      greater_than_or_equal_to: 3,
      less_than_or_equal_to: 32
    )
    |> apply_action(:validate)
    |> case do
      {:ok, values} -> {:ok, to_properties(values)}
      {:error, changeset} -> {:error, changeset}
    end
  end

  # A line break would let a value write extra lines into server.properties.
  defp validate_single_line(changeset, fields) do
    Enum.reduce(fields, changeset, fn field, acc ->
      validate_format(acc, field, ~r/\A[^\r\n]*\z/, message: "must be a single line")
    end)
  end

  defp to_properties(values) do
    Map.new(values, fn {field, value} ->
      {Map.fetch!(@property_keys, field), property_value(field, value)}
    end)
  end

  defp property_value(:level_type, preset), do: "minecraft:" <> preset
  defp property_value(_field, value), do: to_string(value)
end
