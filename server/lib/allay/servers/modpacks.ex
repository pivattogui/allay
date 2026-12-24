defmodule Allay.Servers.Modpacks do
  @moduledoc """
  The modpack side of server creation, reached through `Allay.Servers`:
  browsing Modrinth for packs a dedicated server can run, staging an
  uploaded `.mrpack`, and resolving the chosen pack into what the new server
  row needs before its install starts.

  A pack comes either from Modrinth (a project and one of its versions) or
  from an uploaded file. Only packs on a loader Allay installs are offered:
  Fabric, Forge and NeoForge.
  """

  alias Allay.Minecraft.Modrinth
  alias Allay.Minecraft.Mrpack
  alias Allay.Servers.Import.Session
  alias Allay.Servers.Server

  # Packs made only for a client or for singleplayer have nothing a dedicated
  # server can run.
  @client_environments ~w(client_only singleplayer_only)

  @type pack :: %{
          loader: String.t(),
          minecraft_version: String.t(),
          loader_version: String.t() | nil,
          metadata: map(),
          upload_path: Path.t() | nil,
          import_id: String.t() | nil
        }

  @doc """
  Searches Modrinth for modpacks on a supported loader that a dedicated
  server can run. An empty query lists the most downloaded ones.
  """
  def search(query) do
    facets =
      [["project_type:modpack"], Enum.map(Server.loader_types(), &"categories:#{&1}")] ++
        Enum.map(@client_environments, &["environment!=#{&1}"])

    case Modrinth.search(query, facets) do
      {:ok, hits} -> {:ok, Enum.map(hits, &search_hit/1)}
      {:error, reason} -> {:error, {:catalog_unavailable, reason}}
    end
  end

  @doc "Lists a modpack's versions a dedicated server can run, newest first."
  def versions(project_id) do
    case Modrinth.project_versions(project_id, Server.loader_types(), []) do
      {:ok, versions} ->
        {:ok,
         versions
         |> Enum.filter(&(&1["environment"] not in @client_environments))
         |> Enum.sort_by(& &1["date_published"], :desc)
         |> Enum.map(&version_summary/1)}

      {:error, :not_found} ->
        {:error, :modpack_not_found}

      {:error, reason} ->
        {:error, {:catalog_unavailable, reason}}
    end
  end

  @doc "Reads an uploaded `.mrpack` staged under `import_id`."
  def read_upload(import_id, opts \\ []) do
    with {:ok, path} <- Session.archive_path(import_id, opts),
         {:ok, pack} <- read_pack(path) do
      {:ok, Map.put(pack, :size, File.stat!(path).size)}
    end
  end

  @doc """
  Resolves a creation source into the new server's loader, Minecraft version
  and pack metadata. `{:modrinth, project_id, version_id}` reads Modrinth's
  metadata; the loader version is only known once the pack itself is read,
  during the install. `{:upload, import_id}` reads the staged file.
  """
  @spec resolve({:modrinth, String.t(), String.t()} | {:upload, String.t()}, keyword()) ::
          {:ok, pack()} | {:error, term()}
  def resolve({:modrinth, project_id, version_id}, _opts) do
    with {:ok, version} <- fetch_version(version_id),
         :ok <- belongs_to(version, project_id),
         :ok <- ensure_server_side(version),
         {:ok, loader} <- supported_loader(version["loaders"]),
         {:ok, minecraft_version} <- minecraft_version(version["game_versions"]),
         {:ok, project} <- fetch_project(project_id) do
      {:ok,
       %{
         loader: loader,
         minecraft_version: minecraft_version,
         loader_version: nil,
         upload_path: nil,
         import_id: nil,
         metadata: %{
           "source" => "modrinth",
           "project_id" => project["id"],
           "slug" => project["slug"],
           "version_id" => version["id"],
           "name" => project["title"],
           "version_number" => version["version_number"],
           "icon_url" => project["icon_url"]
         }
       }}
    end
  end

  def resolve({:upload, import_id}, opts) do
    with {:ok, path} <- Session.archive_path(import_id, opts),
         {:ok, pack} <- read_pack(path) do
      {:ok,
       %{
         loader: pack.loader,
         minecraft_version: pack.minecraft_version,
         loader_version: pack.loader_version,
         upload_path: path,
         import_id: import_id,
         metadata: %{
           "source" => "upload",
           "name" => pack.name,
           "version_number" => pack.version_id
         }
       }}
    end
  end

  defp read_pack(path) do
    case Mrpack.read(path) do
      {:ok, pack} -> {:ok, Map.put(pack, :file_count, length(pack.files))}
      {:error, message} -> {:error, {:invalid_modpack, message}}
    end
  end

  defp fetch_version(version_id) do
    case Modrinth.version(version_id) do
      {:ok, version} -> {:ok, version}
      {:error, :not_found} -> {:error, :modpack_not_found}
      {:error, reason} -> {:error, {:catalog_unavailable, reason}}
    end
  end

  defp fetch_project(project_id) do
    case Modrinth.project(project_id) do
      {:ok, project} -> {:ok, project}
      {:error, :not_found} -> {:error, :modpack_not_found}
      {:error, reason} -> {:error, {:catalog_unavailable, reason}}
    end
  end

  # The client names the project it browsed; a version from another project
  # would create a server from a pack the user never saw.
  defp belongs_to(%{"project_id" => project_id}, project_id), do: :ok
  defp belongs_to(_version, _project_id), do: {:error, :modpack_not_found}

  defp ensure_server_side(%{"environment" => environment})
       when environment in @client_environments,
       do: {:error, {:invalid_modpack, "This modpack is made for a client, not a server"}}

  defp ensure_server_side(_version), do: :ok

  defp supported_loader(loaders) when is_list(loaders) do
    case Enum.find(Server.loader_types(), &(&1 in loaders)) do
      nil ->
        {:error,
         {:invalid_modpack,
          "Allay runs Fabric, Forge and NeoForge modpacks; this one is #{Enum.join(loaders, ", ")}"}}

      loader ->
        {:ok, loader}
    end
  end

  defp supported_loader(_loaders), do: {:error, {:invalid_modpack, "The modpack names no loader"}}

  defp minecraft_version([version | _rest]) when is_binary(version), do: {:ok, version}

  defp minecraft_version(_versions),
    do: {:error, {:invalid_modpack, "The modpack names no Minecraft version"}}

  defp search_hit(hit) do
    %{
      project_id: hit["project_id"],
      slug: hit["slug"],
      title: hit["title"],
      description: hit["description"],
      author: hit["author"],
      icon_url: hit["icon_url"],
      downloads: hit["downloads"],
      loaders: Enum.filter(hit["categories"] || [], &(&1 in Server.loader_types()))
    }
  end

  defp version_summary(version) do
    primary = Modrinth.primary_file(version)

    %{
      id: version["id"],
      name: version["name"],
      version_number: version["version_number"],
      version_type: version["version_type"],
      game_versions: version["game_versions"],
      loaders: Enum.filter(version["loaders"] || [], &(&1 in Server.loader_types())),
      published_at: version["date_published"],
      size_bytes: primary && primary["size"]
    }
  end
end
