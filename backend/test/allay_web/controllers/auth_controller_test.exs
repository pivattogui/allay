defmodule AllayWeb.AuthControllerTest do
  use AllayWeb.ConnCase, async: true

  import Allay.AccountsFixtures

  alias Allay.Accounts

  describe "GET /api/auth/status" do
    test "reports setup required on empty database", %{conn: conn} do
      assert json_response(get(conn, ~p"/api/auth/status"), 200) == %{"setupRequired" => true}
    end

    test "reports setup done once the admin exists", %{conn: conn} do
      user_fixture()
      assert json_response(get(conn, ~p"/api/auth/status"), 200) == %{"setupRequired" => false}
    end
  end

  describe "POST /api/auth/setup" do
    test "creates the initial admin", %{conn: conn} do
      conn =
        post(conn, ~p"/api/auth/setup", %{"username" => "admin", "password" => "supersecret123"})

      assert json_response(conn, 200) == %{"message" => "Setup completed successfully"}
      refute Accounts.setup_required?()
    end

    test "409 when already set up", %{conn: conn} do
      user_fixture()

      conn =
        post(conn, ~p"/api/auth/setup", %{"username" => "other", "password" => "supersecret123"})

      assert %{"code" => "SETUP_COMPLETED"} = json_response(conn, 409)
    end

    test "400 with field details on invalid payload", %{conn: conn} do
      conn = post(conn, ~p"/api/auth/setup", %{"username" => "ab", "password" => "short"})
      assert %{"code" => "VALIDATION_ERROR", "details" => details} = json_response(conn, 400)
      assert Map.has_key?(details, "password")
    end
  end

  describe "POST /api/auth/login" do
    setup do
      %{user: user_fixture()}
    end

    test "returns a working token and the user", %{conn: conn, user: user} do
      conn =
        post(conn, ~p"/api/auth/login", %{
          "username" => user.username,
          "password" => valid_password()
        })

      assert %{"token" => token, "user" => %{"id" => id, "username" => username}} =
               json_response(conn, 200)

      assert id == user.id
      assert username == user.username
      assert {:ok, _user} = Accounts.fetch_user_by_api_token(token)
    end

    test "401 on wrong password", %{conn: conn, user: user} do
      conn =
        post(conn, ~p"/api/auth/login", %{"username" => user.username, "password" => "wrong-pass"})

      assert %{"code" => "INVALID_CREDENTIALS"} = json_response(conn, 401)
    end

    test "400 on missing fields", %{conn: conn} do
      conn = post(conn, ~p"/api/auth/login", %{"username" => "admin"})
      assert %{"code" => "VALIDATION_ERROR"} = json_response(conn, 400)
    end
  end

  describe "GET /api/auth/me" do
    setup do
      user = user_fixture()
      %{user: user, token: Accounts.create_user_api_token(user)}
    end

    test "returns the current user", %{conn: conn, user: user, token: token} do
      conn =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> get(~p"/api/auth/me")

      assert %{"user" => %{"id" => id, "username" => _, "createdAt" => _}} =
               json_response(conn, 200)

      assert id == user.id
    end

    test "401 without token", %{conn: conn} do
      assert %{"code" => "UNAUTHORIZED"} = json_response(get(conn, ~p"/api/auth/me"), 401)
    end

    test "401 with invalid token", %{conn: conn} do
      conn =
        conn
        |> put_req_header("authorization", "Bearer garbage")
        |> get(~p"/api/auth/me")

      assert %{"code" => "UNAUTHORIZED"} = json_response(conn, 401)
    end
  end

  describe "DELETE /api/auth/session" do
    test "revokes the presented token", %{conn: conn} do
      user = user_fixture()
      token = Accounts.create_user_api_token(user)
      other_token = Accounts.create_user_api_token(user)
      authed = put_req_header(conn, "authorization", "Bearer #{token}")

      assert response(delete(authed, ~p"/api/auth/session"), 204)

      assert json_response(get(authed, ~p"/api/auth/me"), 401)
      assert {:ok, _} = Accounts.fetch_user_by_api_token(other_token)
    end

    test "401 without a token", %{conn: conn} do
      assert json_response(delete(conn, ~p"/api/auth/session"), 401)
    end
  end

  describe "PUT /api/auth/password" do
    setup %{conn: conn} do
      user = user_fixture()
      token = Accounts.create_user_api_token(user)
      %{user: user, authed: put_req_header(conn, "authorization", "Bearer #{token}")}
    end

    test "changes the password and keeps the session", %{authed: authed, user: user} do
      conn =
        put(authed, ~p"/api/auth/password", %{
          "currentPassword" => valid_password(),
          "newPassword" => "brand-new-pass"
        })

      assert json_response(conn, 200)
      assert json_response(get(authed, ~p"/api/auth/me"), 200)
      assert {:ok, _} = Accounts.authenticate_user(user.username, "brand-new-pass")
    end

    test "400 (not 401) for a wrong current password", %{authed: authed} do
      conn =
        put(authed, ~p"/api/auth/password", %{
          "currentPassword" => "wrong-password",
          "newPassword" => "brand-new-pass"
        })

      assert %{"code" => "INVALID_CURRENT_PASSWORD"} = json_response(conn, 400)
    end

    test "401 without a token", %{conn: conn} do
      assert json_response(put(conn, ~p"/api/auth/password", %{}), 401)
    end
  end

  describe "brute-force throttling" do
    setup do
      previous = Application.get_env(:allay, Allay.Accounts.LoginThrottle)

      Application.put_env(:allay, Allay.Accounts.LoginThrottle,
        max_failures: 3,
        window_ms: 60_000
      )

      on_exit(fn ->
        if previous,
          do: Application.put_env(:allay, Allay.Accounts.LoginThrottle, previous),
          else: Application.delete_env(:allay, Allay.Accounts.LoginThrottle)
      end)

      ip = {10, 9, rem(System.unique_integer([:positive]), 250), 1}
      %{user: user_fixture(), ip: ip}
    end

    defp login(conn, ip, username, password) do
      %{conn | remote_ip: ip}
      |> post(~p"/api/auth/login", %{"username" => username, "password" => password})
    end

    test "returns 429 with Retry-After after repeated failures", %{conn: conn, ip: ip, user: user} do
      for _ <- 1..3, do: assert(json_response(login(conn, ip, user.username, "wrong"), 401))

      blocked = login(conn, ip, user.username, valid_password())
      assert %{"code" => "TOO_MANY_ATTEMPTS"} = json_response(blocked, 429)
      assert [retry_after] = get_resp_header(blocked, "retry-after")
      assert String.to_integer(retry_after) > 0
    end

    test "a successful login clears earlier failures", %{conn: conn, ip: ip, user: user} do
      for _ <- 1..2, do: login(conn, ip, user.username, "wrong")
      assert json_response(login(conn, ip, user.username, valid_password()), 200)

      for _ <- 1..2, do: login(conn, ip, user.username, "wrong")
      assert json_response(login(conn, ip, user.username, "wrong"), 401)
    end

    test "throttles per client address", %{conn: conn, ip: ip, user: user} do
      for _ <- 1..3, do: login(conn, ip, user.username, "wrong")

      assert json_response(login(conn, {10, 8, 0, 1}, user.username, valid_password()), 200)
    end
  end
end
