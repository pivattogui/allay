defmodule AllayWeb.AuthController do
  use AllayWeb, :controller

  alias Allay.Accounts
  alias Allay.Accounts.LoginThrottle
  alias AllayWeb.ClientIp

  action_fallback AllayWeb.FallbackController

  def status(conn, _params) do
    json(conn, %{setupRequired: Accounts.setup_required?()})
  end

  def setup(conn, params) do
    throttle_key = {:setup, ClientIp.from_conn(conn)}

    with :ok <- LoginThrottle.check(throttle_key),
         {:ok, _user} <- record_outcome(throttle_key, Accounts.register_initial_admin(params)) do
      json(conn, %{message: "Setup completed successfully"})
    end
  end

  def login(conn, %{"username" => username, "password" => password})
      when is_binary(username) and is_binary(password) do
    throttle_key = {:login, ClientIp.from_conn(conn)}

    with :ok <- LoginThrottle.check(throttle_key),
         {:ok, user} <-
           record_outcome(throttle_key, Accounts.authenticate_user(username, password)) do
      token = Accounts.create_user_api_token(user)
      json(conn, %{token: token, user: %{id: user.id, username: user.username}})
    end
  end

  def login(_conn, _params) do
    {:error, :missing_credentials}
  end

  def change_password(conn, %{"currentPassword" => current, "newPassword" => new})
      when is_binary(current) and is_binary(new) do
    user = conn.assigns.current_scope.user
    ["Bearer " <> token] = get_req_header(conn, "authorization")
    throttle_key = {:password, ClientIp.from_conn(conn)}

    with :ok <- LoginThrottle.check(throttle_key),
         {:ok, _user} <-
           record_outcome(throttle_key, Accounts.change_password(user, current, new, token)) do
      json(conn, %{message: "Password changed; other sessions were signed out"})
    end
  end

  def change_password(_conn, _params), do: {:error, :missing_credentials}

  def logout(conn, _params) do
    ["Bearer " <> token] = get_req_header(conn, "authorization")
    :ok = Accounts.delete_user_api_token(token)
    send_resp(conn, :no_content, "")
  end

  defp record_outcome(throttle_key, {:ok, _} = success) do
    LoginThrottle.reset(throttle_key)
    success
  end

  defp record_outcome(throttle_key, {:error, _} = failure) do
    LoginThrottle.record_failure(throttle_key)
    failure
  end

  def me(conn, _params) do
    user = conn.assigns.current_scope.user
    json(conn, %{user: %{id: user.id, username: user.username, createdAt: user.inserted_at}})
  end
end
