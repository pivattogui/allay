defmodule Allay.Repo.Migrations.AddServerSnapshotToBackups do
  use Ecto.Migration

  # Archives exclude server.jar, so without these a backup cannot tell which
  # software and version wrote its world. Rows taken before this migration
  # stay null: the version is then asked from the user.
  def change do
    alter table(:backups) do
      add :server_type, :string
      add :server_version, :string
    end
  end
end
