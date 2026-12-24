defmodule Allay.Repo.Migrations.AddLoaderVersionToServers do
  use Ecto.Migration

  # Fabric, Forge and NeoForge servers run a loader version on top of the
  # Minecraft version; the runtime derives the launch command from both.
  def change do
    alter table(:servers) do
      add :loader_version, :string
    end
  end
end
