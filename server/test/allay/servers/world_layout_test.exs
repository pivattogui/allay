defmodule Allay.Servers.WorldLayoutTest do
  use ExUnit.Case, async: true

  alias Allay.Servers.WorldLayout

  @paper_overworld_data "dimensions/minecraft/overworld/data/minecraft"

  describe "level_name/1" do
    test "reads level-name from server.properties" do
      dir = server_dir(%{"server.properties" => "motd=hi\nlevel-name=survival\n"})
      assert WorldLayout.level_name(dir) == "survival"
    end

    test "falls back to world when the file or the key is missing or blank" do
      assert WorldLayout.level_name(server_dir(%{})) == "world"
      assert WorldLayout.level_name(server_dir(%{"server.properties" => "motd=hi\n"})) == "world"

      assert WorldLayout.level_name(server_dir(%{"server.properties" => "level-name= \n"})) ==
               "world"
    end
  end

  describe "to_vanilla/1 — Paper before 26.1" do
    test "moves the Nether and the End into the world folder and drops the siblings" do
      dir =
        server_dir(%{
          "world/level.dat" => "overworld",
          "world_nether/level.dat" => "paper-nether-meta",
          "world_nether/DIM-1/region/r.0.0.mca" => "nether-chunk",
          "world_the_end/level.dat" => "paper-end-meta",
          "world_the_end/DIM1/region/r.0.0.mca" => "end-chunk"
        })

      assert :ok = WorldLayout.to_vanilla(dir)

      assert read(dir, "world/DIM-1/region/r.0.0.mca") == "nether-chunk"
      assert read(dir, "world/DIM1/region/r.0.0.mca") == "end-chunk"
      assert read(dir, "world/level.dat") == "overworld"
      refute File.exists?(Path.join(dir, "world_nether"))
      refute File.exists?(Path.join(dir, "world_the_end"))
    end

    test "replaces a stale dimension Vanilla generated before the conversion" do
      dir =
        server_dir(%{
          "world/DIM-1/region/r.9.9.mca" => "stale",
          "world_nether/DIM-1/region/r.0.0.mca" => "nether-chunk"
        })

      assert :ok = WorldLayout.to_vanilla(dir)

      assert read(dir, "world/DIM-1/region/r.0.0.mca") == "nether-chunk"
      refute File.exists?(Path.join(dir, "world/DIM-1/region/r.9.9.mca"))
      assert Enum.filter(File.ls!(Path.join(dir, "world")), &(&1 =~ "allay-replaced")) == []
    end

    test "follows a custom level-name" do
      dir =
        server_dir(%{
          "server.properties" => "level-name=survival\n",
          "survival/level.dat" => "overworld",
          "survival_nether/DIM-1/region/r.0.0.mca" => "nether-chunk",
          "world_nether/DIM-1/region/r.0.0.mca" => "unrelated"
        })

      assert :ok = WorldLayout.to_vanilla(dir)

      assert read(dir, "survival/DIM-1/region/r.0.0.mca") == "nether-chunk"
      refute File.exists?(Path.join(dir, "survival_nether"))
      assert read(dir, "world_nether/DIM-1/region/r.0.0.mca") == "unrelated"
    end
  end

  describe "to_vanilla/1 — Paper 26.1+" do
    test "moves the per-world data files to the shared data folder" do
      dir =
        server_dir(%{
          "world/#{@paper_overworld_data}/game_rules.dat" => "rules",
          "world/#{@paper_overworld_data}/weather.dat" => "weather",
          "world/#{@paper_overworld_data}/raids.dat" => "raids",
          "world/dimensions/minecraft/the_nether/region/r.0.0.mca" => "nether-chunk"
        })

      assert :ok = WorldLayout.to_vanilla(dir)

      assert read(dir, "world/data/minecraft/game_rules.dat") == "rules"
      assert read(dir, "world/data/minecraft/weather.dat") == "weather"
      # Only the files the Paper guide lists move; per-dimension data stays.
      assert read(dir, "world/#{@paper_overworld_data}/raids.dat") == "raids"
      assert read(dir, "world/dimensions/minecraft/the_nether/region/r.0.0.mca") == "nether-chunk"
    end
  end

  describe "to_vanilla/1 — already Vanilla" do
    test "changes nothing" do
      files = %{
        "world/level.dat" => "overworld",
        "world/DIM-1/region/r.0.0.mca" => "nether-chunk",
        "world/data/minecraft/game_rules.dat" => "rules"
      }

      dir = server_dir(files)
      before = snapshot(dir)

      assert :ok = WorldLayout.to_vanilla(dir)
      assert snapshot(dir) == before
    end
  end

  describe "to_vanilla/1 — failure" do
    test "undoes the moves already done when a later one fails" do
      # `world/data` is a file, so the data-file move cannot create its folder.
      dir =
        server_dir(%{
          "world/data" => "not-a-folder",
          "world/DIM-1/region/r.9.9.mca" => "stale",
          "world_nether/DIM-1/region/r.0.0.mca" => "nether-chunk",
          "world/#{@paper_overworld_data}/game_rules.dat" => "rules"
        })

      before = snapshot(dir)

      assert {:error, _reason} = WorldLayout.to_vanilla(dir)
      assert snapshot(dir) == before
    end
  end

  defp server_dir(files) do
    dir = Path.join(System.tmp_dir!(), "world_layout_#{System.unique_integer([:positive])}")
    File.mkdir_p!(dir)
    on_exit(fn -> File.rm_rf(dir) end)

    Enum.each(files, fn {relative, content} ->
      path = Path.join(dir, relative)
      File.mkdir_p!(Path.dirname(path))
      File.write!(path, content)
    end)

    dir
  end

  defp read(dir, relative), do: File.read!(Path.join(dir, relative))

  defp snapshot(dir) do
    dir
    |> Path.join("**")
    |> Path.wildcard(match_dot: true)
    |> Enum.filter(&File.regular?/1)
    |> Map.new(&{Path.relative_to(&1, dir), File.read!(&1)})
  end
end
