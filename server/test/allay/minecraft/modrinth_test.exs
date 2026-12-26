defmodule Allay.Minecraft.ModrinthTest do
  use ExUnit.Case, async: true

  alias Allay.Minecraft.Modrinth

  defp stub(fun) do
    test_pid = self()

    Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
      conn = Plug.Conn.fetch_query_params(conn)
      {:ok, body, conn} = Plug.Conn.read_body(conn)
      send(test_pid, {:request, conn, body})
      fun.(conn)
    end)
  end

  test "search sends facets as JSON and the identifying User-Agent, and answers the hits" do
    stub(&Req.Test.json(&1, %{"hits" => [%{"slug" => "luckperms"}], "total_hits" => 1}))

    facets = [["project_type:plugin"], ["categories:paper", "categories:spigot"]]
    assert {:ok, [%{"slug" => "luckperms"}]} = Modrinth.search("perms", facets)

    assert_received {:request, conn, ""}
    assert conn.host == "api.modrinth.com"
    assert conn.request_path == "/v2/search"
    assert Jason.decode!(conn.query_params["facets"]) == facets
    assert conn.query_params["query"] == "perms"
    assert conn.query_params["index"] == "relevance"
    assert [user_agent] = Plug.Conn.get_req_header(conn, "user-agent")
    assert user_agent =~ "Allay/"
  end

  test "search without a query ranks by downloads" do
    stub(&Req.Test.json(&1, %{"hits" => []}))

    assert {:ok, []} = Modrinth.search(" ", [["project_type:plugin"]])

    assert_received {:request, conn, ""}
    assert conn.query_params["index"] == "downloads"
  end

  test "project_versions filters by loaders and game versions without changelogs" do
    stub(&Req.Test.json(&1, []))

    assert {:ok, []} = Modrinth.project_versions("luckperms", ["paper"], ["1.21.4"])

    assert_received {:request, conn, ""}
    assert conn.request_path == "/v2/project/luckperms/version"
    assert conn.query_params["loaders"] == ~s(["paper"])
    assert conn.query_params["game_versions"] == ~s(["1.21.4"])
    assert conn.query_params["include_changelog"] == "false"
  end

  test "project_versions leaves out an empty game version filter" do
    stub(&Req.Test.json(&1, []))

    assert {:ok, []} = Modrinth.project_versions("pack", ["fabric"], [])

    assert_received {:request, conn, ""}
    assert conn.query_params["loaders"] == ~s(["fabric"])
    refute Map.has_key?(conn.query_params, "game_versions")
  end

  test "project, version and projects read their endpoints" do
    stub(&Req.Test.json(&1, %{"path" => &1.request_path, "ids" => &1.query_params["ids"]}))

    assert {:ok, %{"path" => "/v2/project/adrenaline"}} = Modrinth.project("adrenaline")
    assert {:ok, %{"path" => "/v2/version/v2"}} = Modrinth.version("v2")

    assert {:ok, %{"path" => "/v2/projects", "ids" => ~s(["a","b"])}} =
             Modrinth.projects(["a", "b"])
  end

  test "versions_from_hashes posts the sha512s" do
    stub(&Req.Test.json(&1, %{"aa" => %{"id" => "v1"}}))

    assert {:ok, %{"aa" => %{"id" => "v1"}}} = Modrinth.versions_from_hashes(["aa"])

    assert_received {:request, conn, body}
    assert conn.method == "POST"
    assert conn.request_path == "/v2/version_files"
    assert Jason.decode!(body) == %{"hashes" => ["aa"], "algorithm" => "sha512"}
  end

  test "an id cannot reach another endpoint" do
    stub(&Req.Test.json(&1, %{}))

    Modrinth.version("abc/../../user")

    assert_received {:request, conn, ""}
    assert conn.request_path == "/v2/version/abc%2F..%2F..%2Fuser"
  end

  test "hash lookups post the hashes, loaders, game versions and version types" do
    stub(&Req.Test.json(&1, %{}))

    assert {:ok, %{}} =
             Modrinth.latest_versions_from_hashes(["aa"], ["paper"], ["1.21.4"], ["release"])

    assert_received {:request, conn, body}
    assert conn.method == "POST"
    assert conn.request_path == "/v2/version_files/update"

    assert Jason.decode!(body) == %{
             "hashes" => ["aa"],
             "algorithm" => "sha512",
             "loaders" => ["paper"],
             "game_versions" => ["1.21.4"],
             "version_types" => ["release"]
           }
  end

  test "empty inputs answer without a request" do
    stub(fn _conn -> raise "no request expected" end)

    assert Modrinth.versions_from_hashes([]) == {:ok, %{}}

    assert Modrinth.latest_versions_from_hashes([], ["paper"], ["1.21.4"], ["release"]) ==
             {:ok, %{}}

    assert Modrinth.projects([]) == {:ok, []}
  end

  test "primary_file/1 prefers the file marked primary" do
    first = %{"filename" => "sources.jar", "primary" => false}
    primary = %{"filename" => "plugin.jar", "primary" => true}

    assert Modrinth.primary_file(%{"files" => [first, primary]}) == primary
    assert Modrinth.primary_file(%{"files" => [first]}) == first
    assert Modrinth.primary_file(%{"files" => []}) == nil
  end

  test "maps 404 to :not_found and other statuses to a message" do
    stub(&Plug.Conn.send_resp(&1, 404, ""))
    assert Modrinth.version("missing") == {:error, :not_found}

    stub(&Plug.Conn.send_resp(&1, 503, ""))
    assert {:error, message} = Modrinth.projects(["a"])
    assert message =~ "503"
  end
end
