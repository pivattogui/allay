defmodule Allay.Servers.InitialPropertiesTest do
  use ExUnit.Case, async: true

  alias Allay.Servers.InitialProperties

  test "returns server.properties keys with string values" do
    assert {:ok, properties} =
             InitialProperties.validate(%{
               level_seed: "-4172144997902289642",
               level_type: "large_biomes",
               hardcore: true,
               difficulty: "hard",
               white_list: true,
               view_distance: 12,
               simulation_distance: 8
             })

    assert properties == %{
             "level-seed" => "-4172144997902289642",
             "level-type" => "minecraft:large_biomes",
             "hardcore" => "true",
             "difficulty" => "hard",
             "white-list" => "true",
             "view-distance" => "12",
             "simulation-distance" => "8"
           }
  end

  test "an empty map yields no properties" do
    assert {:ok, %{}} = InitialProperties.validate(%{})
  end

  test "ignores keys outside the allowlist" do
    assert {:ok, %{}} = InitialProperties.validate(%{rcon_password: "x", pvp: false})
  end

  test "rejects values outside the documented ranges and sets" do
    assert {:error, changeset} =
             InitialProperties.validate(%{
               level_type: "buffet",
               max_players: 0,
               view_distance: 2,
               simulation_distance: 33,
               motd: String.duplicate("a", 60)
             })

    assert Keyword.keys(changeset.errors) |> Enum.sort() ==
             [:level_type, :max_players, :motd, :simulation_distance, :view_distance]
  end

  test "rejects line breaks that would add lines to server.properties" do
    assert {:error, changeset} =
             InitialProperties.validate(%{level_seed: "1\nenable-rcon=false", motd: "a\rb"})

    assert Keyword.has_key?(changeset.errors, :level_seed)
    assert Keyword.has_key?(changeset.errors, :motd)
  end
end
