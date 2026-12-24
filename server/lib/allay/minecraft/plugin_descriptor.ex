defmodule Allay.Minecraft.PluginDescriptor do
  @moduledoc """
  Reads a Bukkit-family plugin's name and version from the descriptor inside
  its jar: `paper-plugin.yml` for Paper plugins, `plugin.yml` otherwise.

  Only top-level `name:` and `version:` lines are read. Both are plain
  scalars in practice, so this avoids a YAML dependency; anything that does
  not fit that shape reads as `nil`.
  """

  @descriptors [~c"paper-plugin.yml", ~c"plugin.yml"]

  @type t :: %{name: String.t() | nil, version: String.t() | nil}

  @spec read(Path.t()) :: t()
  def read(jar_path) do
    case :zip.extract(String.to_charlist(jar_path), [:memory, {:file_list, @descriptors}]) do
      {:ok, [_ | _] = entries} -> entries |> preferred_descriptor() |> parse()
      _missing_or_unreadable -> %{name: nil, version: nil}
    end
  end

  @spec parse(String.t()) :: t()
  def parse(yaml) do
    fields =
      for line <- yaml |> String.trim_leading("﻿") |> String.split(~r/\R/),
          [_, key, raw] <- [Regex.run(~r/\A(name|version):[ \t]*(.*)\z/, line)],
          into: %{},
          do: {key, scalar(raw)}

    %{name: fields["name"], version: fields["version"]}
  end

  defp preferred_descriptor(entries) do
    entries
    |> Enum.sort_by(fn {name, _content} -> Enum.find_index(@descriptors, &(&1 == name)) end)
    |> hd()
    |> elem(1)
  end

  defp scalar(raw) do
    value =
      cond do
        match = Regex.run(~r/\A"((?:[^"\\]|\\.)*)"/, raw) ->
          Enum.at(match, 1)

        match = Regex.run(~r/\A'((?:[^']|'')*)'/, raw) ->
          String.replace(Enum.at(match, 1), "''", "'")

        true ->
          raw |> String.split(~r/\s#/, parts: 2) |> hd()
      end

    case String.trim(value) do
      "" -> nil
      trimmed -> trimmed
    end
  end
end
