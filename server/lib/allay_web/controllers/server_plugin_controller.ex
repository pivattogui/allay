defmodule AllayWeb.ServerPluginController do
  use AllayWeb, :controller

  alias Allay.Servers
  alias AllayWeb.ServerPluginJSON

  action_fallback AllayWeb.FallbackController

  def index(conn, %{"id" => id}) do
    with {:ok, listing} <- Servers.list_plugins(conn.assigns.current_scope, id) do
      json(conn, ServerPluginJSON.index(listing))
    end
  end

  def search(conn, %{"id" => id} = params) do
    query = Map.get(params, "query", "")

    with {:ok, hits} <- Servers.search_plugins(conn.assigns.current_scope, id, query) do
      json(conn, ServerPluginJSON.search(hits))
    end
  end

  def create(conn, %{"id" => id, "projectId" => project_id}) when is_binary(project_id) do
    with {:ok, installation} <- Servers.install_plugin(conn.assigns.current_scope, id, project_id) do
      conn |> put_status(:created) |> json(ServerPluginJSON.installed(installation))
    end
  end

  def create(_conn, _params), do: {:error, :invalid_plugin_request}

  def update(conn, %{"id" => id, "filename" => filename}) do
    with {:ok, installation} <- Servers.update_plugin(conn.assigns.current_scope, id, filename) do
      json(conn, ServerPluginJSON.installed(installation))
    end
  end

  def toggle(conn, %{"id" => id, "filename" => filename, "enabled" => enabled})
      when is_boolean(enabled) do
    scope = conn.assigns.current_scope

    with {:ok, toggled} <- Servers.set_plugin_enabled(scope, id, filename, enabled) do
      json(conn, %{filename: toggled.filename, needsRestart: toggled.needs_restart})
    end
  end

  def toggle(_conn, _params), do: {:error, :invalid_plugin_request}

  def delete(conn, %{"id" => id, "filename" => filename}) do
    with {:ok, removal} <- Servers.remove_plugin(conn.assigns.current_scope, id, filename) do
      json(conn, %{needsRestart: removal.needs_restart})
    end
  end
end
