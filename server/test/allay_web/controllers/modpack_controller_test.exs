defmodule AllayWeb.ModpackControllerTest do
  use AllayWeb.ConnCase, async: false

  import Allay.AccountsFixtures
  import Allay.FakeModpackWorld

  alias Allay.Accounts
  alias Allay.Servers.JavaRegistry
  alias Allay.Servers.Server

  @moduletag :capture_log

  setup %{conn: conn} do
    token = Accounts.create_user_api_token(user_fixture())
    data_dir = Path.join(System.tmp_dir!(), "modpack-ctl-#{System.unique_integer([:positive])}")
    File.mkdir_p!(data_dir)
    previous_data_dir = Application.get_env(:allay, :data_dir)
    Application.put_env(:allay, :data_dir, data_dir)
    JavaRegistry.put(%{21 => fake_java()})
    Req.Test.set_req_test_to_shared()

    on_exit(fn ->
      Req.Test.set_req_test_to_private()
      JavaRegistry.put(%{})
      Application.put_env(:allay, :data_dir, previous_data_dir)
      File.rm_rf!(data_dir)
    end)

    {:ok, conn: put_req_header(conn, "authorization", "Bearer #{token}")}
  end

  describe "GET /api/modpacks/search" do
    test "asks Modrinth for server-capable packs on the loaders Allay installs", %{conn: conn} do
      test_pid = self()

      Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
        conn = Plug.Conn.fetch_query_params(conn)
        send(test_pid, {:search, conn.query_params})

        Req.Test.json(conn, %{
          "hits" => [
            %{
              "project_id" => "pack",
              "slug" => "test-pack",
              "title" => "Test Pack",
              "description" => "A pack",
              "author" => "someone",
              "icon_url" => nil,
              "downloads" => 42,
              "categories" => ["adventure", "neoforge"]
            }
          ],
          "total_hits" => 1,
          "offset" => 0
        })
      end)

      assert %{"hits" => [%{"projectId" => "pack", "loaders" => ["neoforge"]}]} =
               conn |> get("/api/modpacks/search", %{query: ""}) |> json_response(200)

      assert_received {:search, params}
      assert params["index"] == "downloads"

      assert Jason.decode!(params["facets"]) == [
               ["project_type:modpack"],
               ["categories:fabric", "categories:forge", "categories:neoforge"],
               ["environment!=client_only"],
               ["environment!=singleplayer_only"]
             ]
    end
  end

  describe "GET /api/modpacks/:project_id/versions" do
    test "lists the versions a server can run, newest first", %{conn: conn} do
      Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
        Req.Test.json(conn, [
          %{
            "id" => "v1",
            "name" => "1.0",
            "version_number" => "1.0.0",
            "version_type" => "release",
            "game_versions" => ["1.21.1"],
            "loaders" => ["neoforge"],
            "date_published" => "2026-01-01T00:00:00Z",
            "files" => [%{"primary" => true, "size" => 100}]
          },
          %{
            "id" => "v2",
            "name" => "2.0",
            "version_number" => "2.0.0",
            "version_type" => "beta",
            "game_versions" => ["1.21.1"],
            "loaders" => ["neoforge", "quilt"],
            "date_published" => "2026-02-01T00:00:00Z",
            "files" => [%{"primary" => true, "size" => 200}]
          },
          %{
            "id" => "client",
            "name" => "Client",
            "version_number" => "3.0.0",
            "version_type" => "release",
            "game_versions" => ["1.21.1"],
            "loaders" => ["neoforge"],
            "environment" => "client_only",
            "date_published" => "2026-03-01T00:00:00Z",
            "files" => [%{"primary" => true, "size" => 300}]
          }
        ])
      end)

      assert %{"versions" => [newest, oldest]} =
               conn |> get("/api/modpacks/pack/versions") |> json_response(200)

      assert newest == %{
               "id" => "v2",
               "name" => "2.0",
               "versionNumber" => "2.0.0",
               "versionType" => "beta",
               "gameVersions" => ["1.21.1"],
               "loaders" => ["neoforge"],
               "publishedAt" => "2026-02-01T00:00:00Z",
               "sizeBytes" => 200
             }

      assert oldest["id"] == "v1"
    end
  end

  describe "POST /api/modpacks/upload" do
    defp upload(conn, filename, body) do
      conn
      |> put_req_header("content-type", "application/octet-stream")
      |> put_req_header("x-filename", URI.encode(filename))
      |> post("/api/modpacks/upload", body)
    end

    test "stages the pack and says what the server will run", %{conn: conn} do
      assert %{
               "importId" => import_id,
               "name" => "Test Pack",
               "versionNumber" => "2.0.0",
               "minecraftVersion" => "1.21.1",
               "loader" => "neoforge",
               "loaderVersion" => "21.1.268",
               "fileCount" => 1,
               "sizeBytes" => size
             } = conn |> upload("Test Pack.mrpack", mrpack()) |> json_response(200)

      assert is_binary(import_id)
      assert size > 0
    end

    test "refuses another extension and a broken pack", %{conn: conn} do
      assert %{"code" => "INVALID_MODPACK"} =
               conn |> upload("pack.zip", mrpack()) |> json_response(400)

      assert %{"code" => "INVALID_MODPACK"} =
               conn |> upload("pack.mrpack", "not a zip") |> json_response(400)
    end
  end

  describe "creating a server from a modpack" do
    test "answers 202 with the server installing, then it installs", %{conn: conn} do
      stub_world(mrpack())

      body = %{
        name: "Modded",
        port: 25_571,
        eulaAccepted: true,
        source: %{kind: "modpack", projectId: "pack", versionId: "v2"}
      }

      assert %{"server" => server} = conn |> post("/api/servers", body) |> json_response(202)

      assert %{
               "type" => "neoforge",
               "version" => "1.21.1",
               "install" => %{"state" => "installing", "error" => nil},
               "modpack" => %{
                 "name" => "Test Pack",
                 "versionNumber" => "2.0.0",
                 "slug" => "test-pack"
               }
             } = server

      assert %Server{install_state: nil} = await_install(server["id"])

      assert %{"code" => "INSTALL_NOT_FAILED"} =
               conn |> post("/api/servers/#{server["id"]}/install") |> json_response(409)
    end

    test "an unknown modpack is a 404", %{conn: conn} do
      stub_world(mrpack())

      body = %{
        name: "Modded",
        port: 25_571,
        eulaAccepted: true,
        source: %{kind: "modpack", projectId: "pack", versionId: "missing"}
      }

      assert %{"code" => "MODPACK_NOT_FOUND"} =
               conn |> post("/api/servers", body) |> json_response(404)
    end
  end
end
