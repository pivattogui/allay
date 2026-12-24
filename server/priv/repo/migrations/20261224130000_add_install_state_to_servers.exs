defmodule Allay.Repo.Migrations.AddInstallStateToServers do
  use Ecto.Migration

  # A modpack server is created at once and installed in the background:
  # install_state is "installing" or "failed" until it is ready (null).
  # modpack records which pack it came from, for display and retries.
  def change do
    alter table(:servers) do
      add :install_state, :string
      add :install_error, :text
      add :modpack, :map
    end
  end
end
