defmodule Allay.Release do
  @moduledoc """
  Release tasks invoked through `bin/allay eval`: migrations (from the image
  entrypoint) and admin password recovery, without a build tool present.
  """

  @app :allay

  def migrate do
    load_app()

    for repo <- repos() do
      {:ok, _, _} = Ecto.Migrator.with_repo(repo, &Ecto.Migrator.run(&1, :up, all: true))
    end
  end

  def rollback(repo, version) do
    load_app()
    {:ok, _, _} = Ecto.Migrator.with_repo(repo, &Ecto.Migrator.run(&1, :down, to: version))
  end

  @doc """
  Resets a user's password from the host and revokes every session:

      docker compose exec backend bin/allay eval 'Allay.Release.reset_password("admin", "new-password")'

  Exists because the panel has a single admin and no e-mail recovery.
  """
  def reset_password(username, new_password) do
    load_app()
    [repo | _] = repos()

    {:ok, result, _} =
      Ecto.Migrator.with_repo(repo, fn _repo ->
        Allay.Accounts.reset_password(username, new_password)
      end)

    report_reset(result, username)
  end

  defp report_reset({:ok, _user}, username) do
    IO.puts("Password for #{username} was reset; all sessions were signed out.")
  end

  defp report_reset({:error, :user_not_found}, username) do
    IO.puts(:stderr, "No user named #{inspect(username)}.")
    System.halt(1)
  end

  defp report_reset({:error, %Ecto.Changeset{} = changeset}, _username) do
    IO.puts(:stderr, "Password rejected: #{inspect(changeset.errors[:password])}")
    System.halt(1)
  end

  defp repos do
    Application.fetch_env!(@app, :ecto_repos)
  end

  defp load_app do
    Application.load(@app)
  end
end
