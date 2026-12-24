defmodule Allay.Servers.InstallProgressTest do
  use ExUnit.Case, async: true

  alias Allay.Runtime.Event
  alias Allay.Servers.InstallProgress

  setup do
    server_id = Ecto.UUID.generate()
    Phoenix.PubSub.subscribe(Allay.PubSub, Event.topic(server_id))
    %{server_id: server_id}
  end

  defp files_done(done), do: %{state: :installing, phase: :files, done: done, total: 10}

  test "publishes each update and keeps the latest for a client that joins", %{server_id: id} do
    :ok = InstallProgress.report(id, files_done(1))
    :ok = InstallProgress.report(id, files_done(2))

    assert_receive %Event{type: :install, data: %{done: 1}}
    assert_receive %Event{type: :install, data: %{done: 2}}
    assert InstallProgress.get(id).done == 2
  end

  test "the final state is published and not kept", %{server_id: id} do
    :ok = InstallProgress.report(id, files_done(1))
    :ok = InstallProgress.report(id, %{state: :failed, error: "boom"})

    assert_receive %Event{type: :install, data: %{state: :failed, error: "boom"}}
    assert InstallProgress.get(id) == nil
  end
end
