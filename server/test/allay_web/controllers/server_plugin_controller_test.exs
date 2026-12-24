defmodule AllayWeb.ServerPluginControllerTest do
  use AllayWeb.ConnCase, async: false

  import Allay.AccountsFixtures
  import Allay.ServersFixtures

  alias Allay.Accounts
  alias Allay.FakeModrinth

  setup %{conn: conn} do
    token = Accounts.create_user_api_token(user_fixture())
    tmp = Path.join(System.tmp_dir!(), "plugin-ctl-#{System.unique_integer([:positive])}")
    File.mkdir_p!(Path.join(tmp, "plugins"))
    on_exit(fn -> File.rm_rf!(tmp) end)

    server =
      server_fixture(%{type: "paper", version: FakeModrinth.game_version(), directory: tmp})

    bytes = FakeModrinth.plugin_jar("name: LuckPerms\nversion: 1.0\n")

    FakeModrinth.stub(%{
      projects: [FakeModrinth.project("lp", "LuckPerms")],
      versions: [FakeModrinth.version("lp-10", "lp", "1.0", bytes)]
    })

    {:ok,
     conn: put_req_header(conn, "authorization", "Bearer #{token}"),
     server: server,
     plugins_dir: Path.join(tmp, "plugins")}
  end

  test "401 without a token", %{conn: conn, server: server} do
    conn = delete_req_header(conn, "authorization")

    assert conn |> get("/api/servers/#{server.id}/plugins") |> json_response(401)
  end

  test "installs, lists, disables and removes a plugin", %{conn: conn, server: server} do
    base = "/api/servers/#{server.id}/plugins"

    assert %{"installed" => ["lp-1.0.jar"], "needsRestart" => false} =
             conn |> post(base, %{projectId: "lp"}) |> json_response(201)

    assert %{
             "catalogAvailable" => true,
             "plugins" => [
               %{
                 "filename" => "lp-1.0.jar",
                 "enabled" => true,
                 "name" => "LuckPerms",
                 "version" => "1.0",
                 "project" => %{"id" => "lp", "slug" => "luckperms", "iconUrl" => _icon},
                 "update" => nil
               }
             ]
           } = conn |> get(base) |> json_response(200)

    assert %{"filename" => "lp-1.0.jar.disabled", "needsRestart" => false} =
             conn |> patch("#{base}/lp-1.0.jar", %{enabled: false}) |> json_response(200)

    assert %{"needsRestart" => false} =
             conn |> delete("#{base}/lp-1.0.jar.disabled") |> json_response(200)

    assert %{"plugins" => []} = conn |> get(base) |> json_response(200)
  end

  test "search answers camelCase hits", %{conn: conn, server: server} do
    assert %{"hits" => [%{"projectId" => "lp", "title" => "LuckPerms"}], "total" => 1} =
             conn
             |> get("/api/servers/#{server.id}/plugins/search", %{query: "luck", offset: "x"})
             |> json_response(200)
  end

  test "maps plugin errors to their codes", %{conn: conn, server: server, plugins_dir: dir} do
    base = "/api/servers/#{server.id}/plugins"
    File.write!(Path.join(dir, "Homemade.jar"), FakeModrinth.plugin_jar("name: Homemade\n"))

    assert %{"code" => "VALIDATION_ERROR"} = conn |> post(base, %{}) |> json_response(400)

    assert %{"code" => "VALIDATION_ERROR"} =
             conn |> patch("#{base}/Homemade.jar", %{enabled: "no"}) |> json_response(400)

    assert %{"code" => "PLUGIN_PROJECT_NOT_FOUND"} =
             conn |> post(base, %{projectId: "missing"}) |> json_response(404)

    assert %{"code" => "PLUGIN_NOT_IN_CATALOG"} =
             conn |> post("#{base}/Homemade.jar/update") |> json_response(409)

    assert %{"code" => "PLUGIN_NOT_FOUND"} =
             conn |> delete("#{base}/Gone.jar") |> json_response(404)

    assert %{"code" => "INVALID_PLUGIN_FILENAME"} =
             conn |> delete("#{base}/notes.txt") |> json_response(400)
  end

  test "a non-Paper server has no plugins", %{conn: conn, server: server} do
    vanilla = server_fixture(%{type: "vanilla", directory: server.directory})

    assert %{"code" => "PLUGINS_UNSUPPORTED"} =
             conn |> get("/api/servers/#{vanilla.id}/plugins") |> json_response(409)
  end

  test "an unknown server is a 404", %{conn: conn} do
    assert %{"code" => "SERVER_NOT_FOUND"} =
             conn |> get("/api/servers/#{Ecto.UUID.generate()}/plugins") |> json_response(404)
  end
end
