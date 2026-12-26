defmodule Allay.FakeModrinth do
  @moduledoc """
  An in-memory Modrinth for tests, served through the `Req.Test` stub every
  outbound Minecraft request uses. It answers the endpoints
  `Allay.Minecraft.Modrinth` calls and the file downloads, from a catalogue
  of projects, versions and file bodies built with the helpers below.
  """

  import Plug.Conn

  @game_version "1.21.4"

  def game_version, do: @game_version

  @doc "A jar whose `plugin.yml` holds `descriptor`."
  def plugin_jar(descriptor) do
    {:ok, {_name, bytes}} = :zip.create(~c"plugin.jar", [{~c"plugin.yml", descriptor}], [:memory])
    bytes
  end

  def sha512(bytes), do: :crypto.hash(:sha512, bytes) |> Base.encode16(case: :lower)

  def project(id, title) do
    %{
      "id" => id,
      "slug" => String.downcase(title),
      "title" => title,
      "icon_url" => "https://cdn.modrinth.com/data/#{id}/icon.png"
    }
  end

  @doc """
  A version of `project_id` whose primary file has `bytes`. `opts`:
  `:published` (ISO-8601), `:type`, `:dependencies`, `:sha512` (to publish a
  wrong digest).
  """
  def version(id, project_id, version_number, bytes, opts \\ []) do
    filename = "#{project_id}-#{version_number}.jar"

    %{
      "id" => id,
      "project_id" => project_id,
      "version_number" => version_number,
      "version_type" => Keyword.get(opts, :type, "release"),
      "date_published" => Keyword.get(opts, :published, "2026-01-01T00:00:00Z"),
      "dependencies" => Keyword.get(opts, :dependencies, []),
      "loaders" => ["paper", "spigot", "bukkit"],
      "game_versions" => [@game_version],
      "files" => [
        %{
          "url" => "https://cdn.modrinth.com/data/#{project_id}/versions/#{id}/#{filename}",
          "filename" => filename,
          "primary" => true,
          "size" => byte_size(bytes),
          "hashes" => %{"sha512" => Keyword.get(opts, :sha512, sha512(bytes))}
        }
      ],
      "bytes" => bytes
    }
  end

  @doc """
  Serves `catalog` (`%{projects: [project], versions: [version]}`). Pass
  `available: false` to answer every API call with 503, as an outage would.
  The calling process receives `{:modrinth_request, method, path, params}`
  for each request.
  """
  def stub(catalog, opts \\ []) do
    test_pid = self()
    available? = Keyword.get(opts, :available, true)

    Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
      conn = fetch_query_params(conn)
      send(test_pid, {:modrinth_request, conn.method, conn.request_path, conn.query_params})

      cond do
        String.starts_with?(conn.request_path, "/data/") -> serve_file(conn, catalog)
        available? -> route(conn, catalog)
        true -> send_resp(conn, 503, "unavailable")
      end
    end)
  end

  defp route(%{method: "POST", request_path: "/v2/version_files"} = conn, catalog) do
    {conn, %{"hashes" => hashes}} = read_json(conn)
    json(conn, Map.new(for hash <- hashes, v = by_hash(catalog, hash), do: {hash, public(v)}))
  end

  defp route(%{method: "POST", request_path: "/v2/version_files/update"} = conn, catalog) do
    {conn, %{"hashes" => hashes, "loaders" => loaders, "game_versions" => game_versions} = body} =
      read_json(conn)

    version_types = Map.get(body, "version_types", ~w(release beta alpha))

    latest =
      for hash <- hashes,
          current = by_hash(catalog, hash),
          newest = newest(catalog, current["project_id"], loaders, game_versions, version_types),
          into: %{},
          do: {hash, public(newest)}

    json(conn, latest)
  end

  defp route(%{method: "GET", request_path: "/v2/projects"} = conn, catalog) do
    ids = Jason.decode!(conn.query_params["ids"])
    json(conn, Enum.filter(catalog.projects, &(&1["id"] in ids)))
  end

  defp route(%{method: "GET", request_path: "/v2/search"} = conn, catalog) do
    hits =
      Enum.map(catalog.projects, fn project ->
        project
        |> Map.take(["slug", "title", "icon_url"])
        |> Map.merge(%{
          "project_id" => project["id"],
          "description" => "#{project["title"]} plugin",
          "author" => "someone",
          "downloads" => 1_000
        })
      end)

    json(conn, %{"hits" => hits, "total_hits" => length(hits), "offset" => 0, "limit" => 20})
  end

  defp route(%{method: "GET", request_path: "/v2/version/" <> id} = conn, catalog) do
    case Enum.find(catalog.versions, &(&1["id"] == id)) do
      nil -> send_resp(conn, 404, "")
      version -> json(conn, public(version))
    end
  end

  defp route(%{method: "GET", request_path: "/v2/project/" <> rest} = conn, catalog) do
    [project_id, "version"] = String.split(rest, "/")

    if Enum.any?(catalog.projects, &(&1["id"] == project_id)) do
      loaders = Jason.decode!(conn.query_params["loaders"])
      game_versions = Jason.decode!(conn.query_params["game_versions"])

      versions =
        catalog.versions
        |> Enum.filter(
          &(&1["project_id"] == project_id and compatible?(&1, loaders, game_versions))
        )
        |> Enum.sort_by(& &1["date_published"], :desc)

      json(conn, Enum.map(versions, &public/1))
    else
      send_resp(conn, 404, "")
    end
  end

  defp serve_file(conn, catalog) do
    file_url = "https://cdn.modrinth.com" <> conn.request_path

    case Enum.find(catalog.versions, &(hd(&1["files"])["url"] == file_url)) do
      nil -> send_resp(conn, 404, "")
      version -> send_resp(conn, 200, version["bytes"])
    end
  end

  defp by_hash(catalog, hash), do: Enum.find(catalog.versions, &(sha512(&1["bytes"]) == hash))

  defp newest(catalog, project_id, loaders, game_versions, version_types) do
    catalog.versions
    |> Enum.filter(fn version ->
      version["project_id"] == project_id and version["version_type"] in version_types and
        compatible?(version, loaders, game_versions)
    end)
    |> Enum.max_by(& &1["date_published"], fn -> nil end)
  end

  defp compatible?(version, loaders, game_versions) do
    Enum.any?(version["loaders"], &(&1 in loaders)) and
      Enum.any?(version["game_versions"], &(&1 in game_versions))
  end

  defp public(version), do: Map.delete(version, "bytes")

  defp read_json(conn) do
    {:ok, body, conn} = read_body(conn)
    {conn, Jason.decode!(body)}
  end

  defp json(conn, body) do
    conn
    |> put_resp_content_type("application/json")
    |> send_resp(200, Jason.encode!(body))
  end
end
