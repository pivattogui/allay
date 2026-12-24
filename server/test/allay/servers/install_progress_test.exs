defmodule Allay.Servers.InstallProgressTest do
  use ExUnit.Case, async: true

  alias Allay.Runtime.Event
  alias Allay.Servers.InstallProgress

  setup do
    server_id = Ecto.UUID.generate()
    Phoenix.PubSub.subscribe(Allay.PubSub, Event.topic(server_id))
    %{server_id: server_id}
  end

  defp installing(phase, done),
    do: %{state: :installing, phase: phase, message: "m", done: done, total: 10}

  test "publishes the first update and holds back a burst within the same phase", %{server_id: id} do
    :ok = InstallProgress.report(id, installing(:files, 1))
    :ok = InstallProgress.report(id, installing(:files, 2))

    assert_receive %Event{type: :install, data: %{done: 1}}
    refute_receive %Event{type: :install, data: %{done: 2}}, 50

    # Held back, yet what a client joining now would see.
    assert InstallProgress.get(id).done == 2
  end

  test "a new phase is published at once", %{server_id: id} do
    :ok = InstallProgress.report(id, installing(:files, 10))
    :ok = InstallProgress.report(id, installing(:loader, nil))

    assert_receive %Event{type: :install, data: %{phase: :files}}
    assert_receive %Event{type: :install, data: %{phase: :loader}}
  end

  test "the final state is published and not kept", %{server_id: id} do
    :ok = InstallProgress.report(id, installing(:files, 1))
    :ok = InstallProgress.report(id, %{state: :failed, error: "boom"})

    assert_receive %Event{type: :install, data: %{state: :failed, error: "boom"}}
    assert InstallProgress.get(id) == nil
  end
end
