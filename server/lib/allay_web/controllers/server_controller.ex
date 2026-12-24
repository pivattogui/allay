defmodule AllayWeb.ServerController do
  use AllayWeb, :controller

  alias Allay.Runtime
  alias Allay.Servers
  alias AllayWeb.ServerParams

  action_fallback AllayWeb.FallbackController

  plug :put_view, json: AllayWeb.ServerJSON

  def index(conn, _params) do
    scope = conn.assigns.current_scope
    servers = Servers.list_servers(scope)
    pairs = Enum.map(servers, &%{server: &1, status: Runtime.status(&1.id)})
    render(conn, :index, servers: pairs)
  end

  def show(conn, %{"id" => id}) do
    scope = conn.assigns.current_scope

    with {:ok, server} <- fetch_server(scope, id) do
      render(conn, :show, server: server, status: Runtime.status(server.id))
    end
  end

  def create(conn, params) do
    scope = conn.assigns.current_scope

    with {:ok, source} <- creation_source(params),
         attrs =
           params
           |> ServerParams.to_attrs()
           |> Map.put(:source, source)
           |> Map.put(:properties, ServerParams.to_initial_properties(params)),
         opts = [confirm_downgrade: params["confirmDowngrade"] == true],
         {:ok, server} <- Servers.create_server(scope, attrs, opts) do
      # A modpack server exists at once but installs in the background.
      status = if server.install_state == "installing", do: :accepted, else: :created

      conn
      |> put_status(status)
      |> render(:show, server: server, status: Runtime.status(server.id))
    end
  end

  def retry_install(conn, %{"id" => id}) do
    scope = conn.assigns.current_scope

    with {:ok, server} <- not_found_as_server(Servers.retry_install(scope, id)) do
      conn
      |> put_status(:accepted)
      |> render(:show, server: server, status: Runtime.status(server.id))
    end
  end

  defp not_found_as_server({:error, :not_found}), do: {:error, :server_not_found}
  defp not_found_as_server(result), do: result

  def update(conn, %{"id" => id} = params) do
    scope = conn.assigns.current_scope

    with {:ok, _server} <- fetch_server(scope, id),
         {:ok, updated} <- Servers.update_server(scope, id, ServerParams.to_attrs(params)) do
      render(conn, :show, server: updated, status: Runtime.status(updated.id))
    end
  end

  def delete(conn, %{"id" => id}) do
    scope = conn.assigns.current_scope

    with {:ok, _server} <- fetch_server(scope, id),
         :ok <- Servers.delete_server(scope, id) do
      json(conn, %{message: "Server deleted successfully"})
    end
  end

  def migrate(conn, %{"id" => id} = params) do
    scope = conn.assigns.current_scope
    type = Map.get(params, "type")
    version = Map.get(params, "version")

    with :ok <- validate_migrate_input(type, version),
         {:ok, _server} <- fetch_server(scope, id),
         {:ok, result} <- migrate(scope, id, type, version, params["confirmDowngrade"] == true) do
      json(conn, %{
        message: "Migration successful",
        backupId: to_string(result.backup_id),
        migration: %{
          fromType: result.migration.from_type,
          fromVersion: result.migration.from_version,
          toType: result.migration.to_type,
          toVersion: result.migration.to_version
        }
      })
    end
  end

  defp creation_source(params) do
    case ServerParams.to_source(params) do
      {:ok, source} -> {:ok, source}
      :error -> {:error, :invalid_server_source}
    end
  end

  # The context's generic :invalid_server_type is shared with the system
  # /versions endpoint (VALIDATION_ERROR); migration needs its own code.
  defp migrate(scope, id, type, version, confirm_downgrade?) do
    case Servers.migrate_server(scope, id, type, version, confirm_downgrade: confirm_downgrade?) do
      {:error, :invalid_server_type} -> {:error, :invalid_migration_type}
      other -> other
    end
  end

  # Legacy parity: type+version presence is a manual 400 INVALID_INPUT, distinct
  # from the INVALID_SERVER_TYPE the context raises for a present-but-bad type.
  defp validate_migrate_input(type, version)
       when is_binary(type) and type != "" and is_binary(version) and version != "",
       do: :ok

  defp validate_migrate_input(_type, _version), do: {:error, :invalid_input}

  # Translates the context's generic :not_found into the SERVER_NOT_FOUND code.
  defp fetch_server(scope, id) do
    case Servers.get_server(scope, id) do
      {:ok, server} -> {:ok, server}
      {:error, :not_found} -> {:error, :server_not_found}
    end
  end
end
