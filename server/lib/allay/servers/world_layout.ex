defmodule Allay.Servers.WorldLayout do
  @moduledoc """
  Converts a world last written by Paper into the layout a Vanilla server
  reads, so switching software never makes the Nether or the End look reset.

  Paper before 26.1 (inherited from CraftBukkit) keeps the Nether and the End
  in sibling folders, `<level-name>_nether/DIM-1` and
  `<level-name>_the_end/DIM1`, while Vanilla only reads `<level-name>/DIM-1`
  and `<level-name>/DIM1`. From 26.1 both share the
  `<level-name>/dimensions/minecraft/<dimension>` tree, but Paper keeps five
  data files under the Overworld that Vanilla expects in the shared
  `<level-name>/data/minecraft`.

  Both conversions follow https://docs.papermc.io/paper/migration/ ("To
  Vanilla" and "To Vanilla (pre 26.1)"). They are applied in that order, so a
  pre-26.1 Paper world still lands where a 26.1+ Vanilla server upgrades it.
  The reverse direction needs nothing here: Paper converts a Vanilla world on
  its own at startup.

  `to_vanilla/1` is idempotent: a world already in the Vanilla layout yields
  no moves.
  """

  require Logger

  alias Allay.Minecraft.Properties
  alias Allay.Servers.Files.PathSandbox

  @default_level_name "world"

  @legacy_dimensions [{"_nether", "DIM-1"}, {"_the_end", "DIM1"}]

  @paper_overworld_data "dimensions/minecraft/overworld/data/minecraft"
  @shared_data "data/minecraft"
  @paper_overworld_data_files ~w(
    game_rules.dat scheduled_events.dat wandering_trader.dat weather.dat
    world_gen_settings.dat
  )

  @doc """
  The world folder the server loads: `level-name` from `server.properties`,
  or `"world"` when the file or the key is missing or blank.
  """
  @spec level_name(String.t()) :: String.t()
  def level_name(server_dir) do
    case File.read(Path.join(server_dir, "server.properties")) do
      {:ok, raw} -> level_name_from_properties(raw)
      {:error, _reason} -> @default_level_name
    end
  end

  @doc """
  `level-name` from raw `server.properties` text, or `"world"` when the key is
  missing or blank.
  """
  @spec level_name_from_properties(String.t()) :: String.t()
  def level_name_from_properties(raw) do
    case raw |> Properties.parse() |> Map.get("level-name", "") |> String.trim() do
      "" -> @default_level_name
      name -> name
    end
  end

  @doc """
  Moves Paper-only world data in `server_dir` to where Vanilla reads it.

  A destination that already exists is replaced: on a Paper server it is a
  leftover Paper never reads. Moves are renames inside the server directory;
  if one fails, the ones already done are undone, so the world is never left
  half-converted. Returns `:ok` or `{:error, reason}`.
  """
  @spec to_vanilla(String.t()) :: :ok | {:error, term()}
  def to_vanilla(server_dir) do
    level = level_name(server_dir)

    with {:ok, moves} <- plan_vanilla_moves(server_dir, level) do
      apply_moves(server_dir, level, moves)
    end
  end

  defp plan_vanilla_moves(server_dir, level) do
    legacy =
      Enum.map(@legacy_dimensions, fn {suffix, dimension} ->
        {"#{level}#{suffix}/#{dimension}", "#{level}/#{dimension}"}
      end)

    paper_data =
      Enum.map(@paper_overworld_data_files, fn file ->
        {"#{level}/#{@paper_overworld_data}/#{file}", "#{level}/#{@shared_data}/#{file}"}
      end)

    planned =
      Enum.reduce_while(legacy ++ paper_data, [], fn {source, destination}, moves ->
        case resolve_move(server_dir, source, destination) do
          {:ok, nil} -> {:cont, moves}
          {:ok, move} -> {:cont, [move | moves]}
          {:error, reason} -> {:halt, {:error, reason}}
        end
      end)

    case planned do
      {:error, reason} -> {:error, reason}
      moves -> {:ok, Enum.reverse(moves)}
    end
  end

  defp resolve_move(server_dir, source, destination) do
    with {:ok, source_path, _} <- PathSandbox.resolve(server_dir, source),
         {:ok, destination_path, _} <- PathSandbox.resolve(server_dir, destination) do
      if File.exists?(source_path),
        do: {:ok, %{source: source_path, destination: destination_path}},
        else: {:ok, nil}
    end
  end

  defp apply_moves(_server_dir, _level, []), do: :ok

  defp apply_moves(server_dir, level, moves) do
    case run_moves(moves, []) do
      {:ok, done} ->
        discard_replaced(done)
        remove_emptied_siblings(server_dir, level, moves)
        Logger.info("converted #{length(moves)} Paper world path(s) to the Vanilla layout")
        :ok

      {:error, reason, done} ->
        undo(done)
        {:error, reason}
    end
  end

  defp run_moves([], done), do: {:ok, done}

  defp run_moves([move | rest], done) do
    case move_into_place(move) do
      {:ok, applied} -> run_moves(rest, [applied | done])
      {:error, reason} -> {:error, reason, done}
    end
  end

  # A replaced destination is set aside rather than deleted, so `undo/1` can
  # put it back if a later move fails.
  defp move_into_place(%{source: source, destination: destination}) do
    aside = if File.exists?(destination), do: aside_path(destination)

    with :ok <- set_aside(destination, aside),
         :ok <- File.mkdir_p(Path.dirname(destination)),
         :ok <- File.rename(source, destination) do
      {:ok, %{source: source, destination: destination, aside: aside}}
    else
      {:error, reason} ->
        restore_aside(destination, aside)
        {:error, {source, reason}}
    end
  end

  defp set_aside(_destination, nil), do: :ok
  defp set_aside(destination, aside), do: File.rename(destination, aside)

  defp restore_aside(_destination, nil), do: :ok

  defp restore_aside(destination, aside) do
    if File.exists?(aside), do: File.rename(aside, destination), else: :ok
  end

  defp aside_path(path), do: "#{path}.allay-replaced-#{System.unique_integer([:positive])}"

  defp undo(done) do
    Enum.each(done, fn %{source: source, destination: destination, aside: aside} ->
      File.rename(destination, source)
      restore_aside(destination, aside)
    end)
  end

  defp discard_replaced(done) do
    Enum.each(done, fn %{aside: aside} -> if aside, do: File.rm_rf(aside) end)
  end

  # After its dimension moves out, a pre-26.1 sibling folder only holds Paper's
  # per-world metadata (level.dat, uid.dat, paper-world.yml). The Paper guide
  # deletes it; leaving it would let Paper pick the stale copy up again if the
  # server is ever switched back.
  defp remove_emptied_siblings(server_dir, level, moves) do
    moved_sources = MapSet.new(moves, & &1.source)

    Enum.each(@legacy_dimensions, fn {suffix, dimension} ->
      with {:ok, sibling, _} <- PathSandbox.resolve(server_dir, "#{level}#{suffix}"),
           true <- MapSet.member?(moved_sources, Path.join(sibling, dimension)) do
        File.rm_rf(sibling)
      end
    end)
  end
end
