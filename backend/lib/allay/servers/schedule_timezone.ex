defmodule Allay.Servers.ScheduleTimezone do
  @moduledoc """
  The IANA time zone scheduled restart cron expressions are evaluated in,
  configured through `ALLAY_TIMEZONE` (default `Etc/UTC`). Self-hosters write
  "daily at 4 AM" meaning their local 4 AM, not UTC.
  """

  @spec name() :: String.t()
  def name, do: Application.fetch_env!(:allay, :schedule_timezone)

  @doc "Raises at boot when the configured zone is unknown, instead of silently using UTC."
  @spec validate!() :: :ok
  def validate! do
    case DateTime.now(name()) do
      {:ok, _} ->
        :ok

      {:error, reason} ->
        raise ArgumentError,
              "ALLAY_TIMEZONE=#{inspect(name())} is not a valid IANA time zone " <>
                "(#{inspect(reason)}); use a name such as America/Sao_Paulo"
    end
  end

  @doc "Wall-clock time in the schedule zone, truncated to the minute."
  @spec local_minute(DateTime.t()) :: NaiveDateTime.t()
  def local_minute(%DateTime{} = at) do
    at
    |> DateTime.shift_zone!(name())
    |> DateTime.to_naive()
    |> NaiveDateTime.truncate(:second)
    |> Map.put(:second, 0)
  end
end
