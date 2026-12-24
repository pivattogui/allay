defmodule Allay.Minecraft.PluginDescriptorTest do
  use ExUnit.Case, async: true

  alias Allay.Minecraft.PluginDescriptor

  setup do
    dir = Path.join(System.tmp_dir!(), "descriptor-#{System.unique_integer([:positive])}")
    File.mkdir_p!(dir)
    on_exit(fn -> File.rm_rf!(dir) end)
    %{dir: dir}
  end

  defp write_jar(dir, entries) do
    path = Path.join(dir, "plugin.jar")
    files = for {name, content} <- entries, do: {String.to_charlist(name), content}
    {:ok, _} = :zip.create(String.to_charlist(path), files)
    path
  end

  describe "parse/1" do
    test "reads top-level name and version" do
      yaml = """
      name: LuckPerms
      version: 5.5.95
      main: me.lucko.luckperms.bukkit.loader.BukkitLoaderPlugin
      commands:
        lp:
          description: Manage permissions
      """

      assert PluginDescriptor.parse(yaml) == %{name: "LuckPerms", version: "5.5.95"}
    end

    test "unquotes scalars and drops trailing comments" do
      yaml = """
      name: "Essentials X"
      version: '2.21.0 ''dev''' # built by CI
      """

      assert PluginDescriptor.parse(yaml) == %{name: "Essentials X", version: "2.21.0 'dev'"}
    end

    test "ignores indented keys and a byte order mark" do
      yaml = "﻿name: Outer\r\npermissions:\r\n  name: inner\r\n"

      assert PluginDescriptor.parse(yaml) == %{name: "Outer", version: nil}
    end

    test "blank values read as nil" do
      assert PluginDescriptor.parse("name:\nversion: ''\n") == %{name: nil, version: nil}
    end
  end

  describe "read/1" do
    test "prefers paper-plugin.yml over plugin.yml", %{dir: dir} do
      jar =
        write_jar(dir, [
          {"plugin.yml", "name: Bukkit Name\nversion: 1\n"},
          {"paper-plugin.yml", "name: Paper Name\nversion: 2\n"}
        ])

      assert PluginDescriptor.read(jar) == %{name: "Paper Name", version: "2"}
    end

    test "a jar without a descriptor reads as nil fields", %{dir: dir} do
      jar = write_jar(dir, [{"META-INF/MANIFEST.MF", "Manifest-Version: 1.0\n"}])

      assert PluginDescriptor.read(jar) == %{name: nil, version: nil}
    end

    test "a file that is not a zip reads as nil fields", %{dir: dir} do
      path = Path.join(dir, "broken.jar")
      File.write!(path, "not a zip")

      assert PluginDescriptor.read(path) == %{name: nil, version: nil}
    end
  end
end
