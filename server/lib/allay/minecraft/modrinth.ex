defmodule Allay.Minecraft.Modrinth do
  @moduledoc """
  Client for the Modrinth API v2 (https://docs.modrinth.com/api/), the
  catalogue Allay installs plugins from.

  Modrinth requires a uniquely identifying User-Agent and limits each IP to
  300 requests per minute. Every call returns `{:ok, decoded_body}`,
  `{:error, :not_found}` for a 404, or `{:error, message}` when Modrinth
  answers with another status or cannot be reached.
  """

  alias Allay.Minecraft.UserAgent

  @base_url "https://api.modrinth.com/v2"

  @doc """
  Searches projects. `facets` is a list of OR-groups that are ANDed together,
  e.g. `[["project_type:plugin"], ["versions:1.21.4"]]`. `opts` accepts
  `:index` (`"relevance"`, `"downloads"`, …), `:limit` and `:offset`.
  """
  def search(query, facets, opts \\ []) do
    get("/search",
      query: query,
      facets: Jason.encode!(facets),
      index: Keyword.get(opts, :index, "relevance"),
      limit: Keyword.get(opts, :limit, 20),
      offset: Keyword.get(opts, :offset, 0)
    )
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

  @doc """
  Maps file hashes to the version each file belongs to. Hashes Modrinth does
  not know are absent from the result. `algorithm` is `"sha1"` or `"sha512"`.
  """
  def versions_from_hashes([], _algorithm), do: {:ok, %{}}

  def versions_from_hashes(hashes, algorithm) do
    post("/version_files", %{hashes: hashes, algorithm: algorithm})
  end

  @doc """
  Maps file hashes to the newest version of the same project that supports
  any of `loaders` and `game_versions`.
  """
  def latest_versions_from_hashes([], _algorithm, _loaders, _game_versions), do: {:ok, %{}}

  def latest_versions_from_hashes(hashes, algorithm, loaders, game_versions) do
    post("/version_files/update", %{
      hashes: hashes,
      algorithm: algorithm,
      loaders: loaders,
      game_versions: game_versions
    })
  end

  defp get(path, params \\ []) do
    request() |> Req.get(url: path, params: params) |> handle_response()
  end

  defp post(path, body) do
    request() |> Req.post(url: path, json: body) |> handle_response()
  end

  defp request do
    Req.new(
      base_url: @base_url,
      headers: [{"user-agent", UserAgent.value()}, {"accept", "application/json"}]
    )
    |> Req.merge(Application.get_env(:allay, :minecraft_req_options, []))
  end

  defp handle_response({:ok, %{status: 200, body: body}}), do: {:ok, body}
  defp handle_response({:ok, %{status: 404}}), do: {:error, :not_found}

  defp handle_response({:ok, %{status: status}}),
    do: {:error, "Modrinth answered with status #{status}"}

  defp handle_response({:error, exception}),
    do: {:error, "Modrinth could not be reached: #{Exception.message(exception)}"}

  # Ids and slugs come from the client; encoding keeps a "/" from reaching
  # another endpoint.
  defp path_segment(value), do: URI.encode(value, &URI.char_unreserved?/1)
end
