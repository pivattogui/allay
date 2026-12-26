defmodule Allay.Minecraft.Modrinth do
  @moduledoc """
  Client for the Modrinth API v2 (https://docs.modrinth.com/api/), the
  catalogue Allay installs plugins from.

  Modrinth limits each IP to 300 requests per minute. Every call returns
  `{:ok, decoded_body}`, `{:error, :not_found}` for a 404, or
  `{:error, message}` when Modrinth answers with another status or cannot be
  reached. Files are identified by their sha512.
  """

  alias Allay.Minecraft.Request

  @base_url "https://api.modrinth.com/v2"
  @search_page_size 20

  @doc """
  The first page of projects matching `query` and `facets`, a list of
  OR-groups that are ANDed together, e.g. `[["project_type:plugin"],
  ["versions:1.21.4"]]`. Without a query, relevance ranks arbitrarily, so the
  most downloaded come first.
  """
  def search(query, facets) do
    index = if String.trim(query) == "", do: "downloads", else: "relevance"

    params = [
      query: query,
      facets: Jason.encode!(facets),
      index: index,
      limit: @search_page_size
    ]

    with {:ok, body} <- get("/search", params), do: {:ok, body["hits"]}
  end

  @doc """
  Lists a project's versions that support any of `loaders` and, unless the
  list is empty, any of `game_versions`.
  """
  def project_versions(project_id, loaders, game_versions) do
    params =
      [loaders: Jason.encode!(loaders), include_changelog: false] ++
        if(game_versions == [], do: [], else: [game_versions: Jason.encode!(game_versions)])

    get("/project/#{path_segment(project_id)}/version", params)
  end

  @doc "Fetches one project by id or slug."
  def project(project_id), do: get("/project/#{path_segment(project_id)}")

  @doc "Fetches one version by id."
  def version(version_id), do: get("/version/#{path_segment(version_id)}")

  @doc "Fetches several projects by id or slug, in no particular order."
  def projects([]), do: {:ok, []}
  def projects(ids), do: get("/projects", ids: Jason.encode!(ids))

  @doc "Maps sha512s to the version each file belongs to; unknown files are absent."
  def versions_from_hashes([]), do: {:ok, %{}}

  def versions_from_hashes(sha512s),
    do: post("/version_files", %{hashes: sha512s, algorithm: "sha512"})

  @doc """
  Maps sha512s to the newest version of the same project that supports any
  of `loaders` and `game_versions`, among the `version_types` given
  (`"release"`, `"beta"`, `"alpha"`).
  """
  def latest_versions_from_hashes([], _loaders, _game_versions, _version_types), do: {:ok, %{}}

  def latest_versions_from_hashes(sha512s, loaders, game_versions, version_types) do
    post("/version_files/update", %{
      hashes: sha512s,
      algorithm: "sha512",
      loaders: loaders,
      game_versions: game_versions,
      version_types: version_types
    })
  end

  @doc "The file a version downloads as: the one marked primary, else the first; nil without files."
  def primary_file(%{"files" => [first | _] = files}),
    do: Enum.find(files, first, & &1["primary"])

  def primary_file(_version), do: nil

  defp get(path, params \\ []), do: request() |> Req.get(url: path, params: params) |> answer()
  defp post(path, body), do: request() |> Req.post(url: path, json: body) |> answer()

  defp request, do: Request.new(base_url: @base_url, headers: [{"accept", "application/json"}])

  defp answer({:ok, %{status: 200, body: body}}), do: {:ok, body}
  defp answer({:ok, %{status: 404}}), do: {:error, :not_found}
  defp answer({:ok, %{status: status}}), do: {:error, "Modrinth answered with status #{status}"}

  defp answer({:error, exception}),
    do: {:error, "Modrinth could not be reached: #{Exception.message(exception)}"}

  # Ids and slugs come from the client; encoding keeps a "/" from reaching
  # another endpoint.
  defp path_segment(value), do: URI.encode(value, &URI.char_unreserved?/1)
end
