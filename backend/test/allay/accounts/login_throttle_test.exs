defmodule Allay.Accounts.LoginThrottleTest do
  use ExUnit.Case, async: false

  alias Allay.Accounts.LoginThrottle

  setup do
    previous = Application.get_env(:allay, LoginThrottle)
    Application.put_env(:allay, LoginThrottle, max_failures: 3, window_ms: 200)

    on_exit(fn ->
      if previous,
        do: Application.put_env(:allay, LoginThrottle, previous),
        else: Application.delete_env(:allay, LoginThrottle)
    end)

    %{key: {:login, "throttle-#{System.unique_integer([:positive])}"}}
  end

  test "blocks after max failures within the window", %{key: key} do
    for _ <- 1..3, do: LoginThrottle.record_failure(key)

    assert {:error, {:throttled, retry_after}} = LoginThrottle.check(key)
    assert retry_after >= 1
  end

  test "allows attempts below the limit", %{key: key} do
    for _ <- 1..2, do: LoginThrottle.record_failure(key)
    assert :ok = LoginThrottle.check(key)
  end

  test "unblocks once the window expires", %{key: key} do
    for _ <- 1..3, do: LoginThrottle.record_failure(key)
    Process.sleep(250)

    assert :ok = LoginThrottle.check(key)
    LoginThrottle.record_failure(key)
    assert :ok = LoginThrottle.check(key)
  end

  test "reset clears the counter", %{key: key} do
    for _ <- 1..3, do: LoginThrottle.record_failure(key)
    LoginThrottle.reset(key)
    assert :ok = LoginThrottle.check(key)
  end
end
