defmodule AllayWeb.ModpackController do
  @moduledoc "Modrinth modpacks and `.mrpack` uploads a new server can be created from."

  use AllayWeb, :controller

  alias Allay.Servers
  alias AllayWeb.UploadStream

  action_fallback AllayWeb.FallbackController

  def search(conn, params) do
    scope = conn.assigns.current_scope
    query = Map.get(params, "query", "")

    with {:ok, results} <- Servers.search_modpacks(scope, query, parse_offset(params["offset"])) do
      json(conn, %{
        hits: Enum.map(results.hits, &hit/1),
        total: results.total,
        offset: results.offset
      })
    end
  end

  def versions(conn, %{"project_id" => project_id}) do
    with {:ok, versions} <- Servers.modpack_versions(conn.assigns.current_scope, project_id) do
      json(conn, %{versions: Enum.map(versions, &version/1)})
    end
  end

  # Streams the pack to disk, then reads its index so the form can show what
  # the server will run before it is created.
  def upload(conn, _params) do
    scope = conn.assigns.current_scope

    with {:ok, filename} <- fetch_filename(conn),
         :ok <- validate_extension(filename),
         {:ok, import_id, destination} <- Servers.begin_modpack_upload(scope, filename),
         {:ok, conn, _size} <- stream_upload(conn, destination, import_id),
         {:ok, pack} <- read_upload(import_id) do
      json(conn, %{
        importId: import_id,
        name: pack.name,
        versionNumber: pack.version_id,
        minecraftVersion: pack.minecraft_version,
        loader: pack.loader,
        loaderVersion: pack.loader_version,
        fileCount: pack.file_count,
        sizeBytes: pack.size
      })
    end
  end

  defp fetch_filename(conn) do
    case get_req_header(conn, "x-filename") do
      [raw | _] when raw != "" -> {:ok, URI.decode(raw)}
      _missing -> {:error, :no_file}
    end
  end

  defp validate_extension(filename) do
    if String.ends_with?(String.downcase(filename), ".mrpack"),
      do: :ok,
      else: {:error, {:invalid_modpack, "Upload a Modrinth modpack (.mrpack)"}}
  end

  defp stream_upload(conn, destination, import_id) do
    case UploadStream.write(conn, destination) do
      {:ok, _conn, _size} = success ->
        success

      error ->
        Servers.discard_import(import_id)
        error
    end
  end

  defp read_upload(import_id) do
    case Servers.read_modpack_upload(import_id) do
      {:ok, pack} ->
        {:ok, pack}

      error ->
        Servers.discard_import(import_id)
        error
    end
  end

  defp parse_offset(value) when is_binary(value) do
    case Integer.parse(value) do
      {offset, ""} when offset >= 0 -> offset
      _invalid -> 0
    end
  end

  defp parse_offset(_value), do: 0

  defp hit(hit) do
    %{
      projectId: hit.project_id,
      slug: hit.slug,
      title: hit.title,
      description: hit.description,
      author: hit.author,
      iconUrl: hit.icon_url,
      downloads: hit.downloads,
      loaders: hit.loaders
    }
  end

  defp version(version) do
    %{
      id: version.id,
      name: version.name,
      versionNumber: version.version_number,
      versionType: version.version_type,
      gameVersions: version.game_versions,
      loaders: version.loaders,
      publishedAt: version.published_at,
      sizeBytes: version.size_bytes
    }
  end
end
