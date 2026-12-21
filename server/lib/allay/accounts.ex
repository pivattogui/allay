defmodule Allay.Accounts do
  @moduledoc """
  Single-admin identity: initial setup, login, API tokens.
  """

  alias Allay.Accounts.{User, UserToken}
  alias Allay.Repo

  def setup_required? do
    Repo.aggregate(User, :count) == 0
  end

  @doc """
  Registers the first (and only) user. Concurrent setups with distinct
  usernames are not guarded at the DB level (check-then-insert race) —
  acceptable for a single-admin homelab flow.
  """
  def register_initial_admin(attrs) do
    if setup_required?() do
      %User{}
      |> User.registration_changeset(attrs)
      |> Repo.insert()
    else
      {:error, :already_setup}
    end
  end

  def authenticate_user(username, password)
      when is_binary(username) and is_binary(password) do
    user = Repo.get_by(User, username: username)

    if User.valid_password?(user, password) do
      {:ok, user}
    else
      {:error, :invalid_credentials}
    end
  end

  def create_user_api_token(%User{} = user) do
    {encoded_token, user_token} = UserToken.build_api_token(user)
    Repo.insert!(user_token)
    encoded_token
  end

  def fetch_user_by_api_token(token) when is_binary(token) do
    with {:ok, query} <- UserToken.verify_api_token_query(token),
         %User{} = user <- Repo.one(query) do
      {:ok, user}
    else
      _ -> :error
    end
  end

  @doc "Revokes an API token so it stops authenticating immediately. Idempotent."
  def delete_user_api_token(token) when is_binary(token) do
    with {:ok, query} <- UserToken.api_token_query(token) do
      Repo.delete_all(query)
    end

    :ok
  end

  @doc """
  Changes the password after re-checking the current one. Every other session
  is revoked, since a password change usually means the old one leaked; the
  session that made the change (`current_token`) keeps working.
  """
  def change_password(%User{} = user, current_password, new_password, current_token)
      when is_binary(current_password) and is_binary(new_password) do
    if User.valid_password?(user, current_password) do
      update_password(user, new_password, current_token)
    else
      {:error, :invalid_current_password}
    end
  end

  @doc """
  Sets a new password without the current one, for recovery from the host
  (`Allay.Release.reset_password/2`). Revokes every session.
  """
  def reset_password(username, new_password)
      when is_binary(username) and is_binary(new_password) do
    case Repo.get_by(User, username: username) do
      nil -> {:error, :user_not_found}
      user -> update_password(user, new_password, nil)
    end
  end

  defp update_password(user, new_password, kept_token) do
    Repo.transact(fn ->
      with {:ok, updated} <-
             user |> User.password_changeset(%{password: new_password}) |> Repo.update() do
        Repo.delete_all(UserToken.user_api_tokens_query(updated, kept_token))
        {:ok, updated}
      end
    end)
  end
end
