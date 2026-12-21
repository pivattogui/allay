defmodule Allay.Servers.ScheduleTimezoneTest do
  use ExUnit.Case, async: false

  alias Allay.Servers.ScheduleTimezone

  setup do
    previous = Application.fetch_env!(:allay, :schedule_timezone)
    on_exit(fn -> Application.put_env(:allay, :schedule_timezone, previous) end)
  end

  test "validate! accepts an IANA zone" do
    Application.put_env(:allay, :schedule_timezone, "Europe/Lisbon")
    assert :ok = ScheduleTimezone.validate!()
  end

  test "validate! rejects an unknown zone with an actionable message" do
    Application.put_env(:allay, :schedule_timezone, "Mars/Olympus")

    assert_raise ArgumentError, ~r/ALLAY_TIMEZONE="Mars\/Olympus"/, fn ->
      ScheduleTimezone.validate!()
    end
  end

  test "local_minute converts to the zone and drops seconds" do
    Application.put_env(:allay, :schedule_timezone, "America/Sao_Paulo")

    assert ScheduleTimezone.local_minute(~U[2026-06-12 10:00:42Z]) ==
             ~N[2026-06-12 07:00:00]
  end
end
