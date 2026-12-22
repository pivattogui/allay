defmodule Allay.Minecraft.VersionsTest do
  use ExUnit.Case, async: true

  alias Allay.Minecraft.Versions

  @manifest %{
    "versions" => [
      %{
        "id" => "26.1.2",
        "type" => "release",
        "releaseTime" => "2026-05-01T00:00:00Z",
        "url" => "https://piston-meta.example/26.1.2.json"
      },
      %{
        "id" => "26.2-rc1",
        "type" => "snapshot",
        "releaseTime" => "2026-05-10T00:00:00Z",
        "url" => "https://piston-meta.example/26.2-rc1.json"
      },
      %{
        "id" => "1.21.11",
        "type" => "release",
        "releaseTime" => "2025-11-01T00:00:00Z",
        "url" => "https://piston-meta.example/1.21.11.json"
      }
    ]
  }

  @meta_26_1_2 %{
    "javaVersion" => %{"majorVersion" => 25},
    "downloads" => %{
      "server" => %{"url" => "https://piston-data.example/server-26.1.2.jar", "sha1" => "abc123"}
    }
  }

  defp stub_routes(routes) do
    Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
      key = {conn.host, conn.request_path}

      case Map.fetch(routes, key) do
        {:ok, body} -> Req.Test.json(conn, body)
        :error -> Plug.Conn.send_resp(conn, 404, "not stubbed: #{inspect(key)}")
      end
    end)
  end

  # Fill v3: `/versions` lists versions newest-first; `/versions/:id/builds`
  # must be called with `channel=STABLE` and returns builds newest-first.
  defp stub_paper(stable_builds_by_version, version_ids) do
    Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
      assert conn.host == "fill.papermc.io"

      case String.split(conn.request_path, "/", trim: true) do
        ["v3", "projects", "paper", "versions"] ->
          Req.Test.json(conn, %{"versions" => Enum.map(version_ids, &paper_version_entry/1)})

        ["v3", "projects", "paper", "versions", version, "builds"] ->
          assert URI.decode_query(conn.query_string) == %{"channel" => "STABLE"}
          respond_with_builds(conn, Map.fetch(stable_builds_by_version, version))
      end
    end)
  end

  defp respond_with_builds(conn, {:ok, builds}), do: Req.Test.json(conn, builds)
  defp respond_with_builds(conn, :error), do: Plug.Conn.send_resp(conn, 404, "unknown version")

  defp paper_version_entry(id), do: %{"version" => %{"id" => id}, "builds" => [1]}

  defp stable_build(id) do
    %{
      "id" => id,
      "channel" => "STABLE",
      "downloads" => %{
        "server:default" => %{
          "url" => "https://fill-data.example/paper-#{id}.jar",
          "checksums" => %{"sha256" => "sha256-#{id}"}
        }
      }
    }
  end

  describe "available_versions/1" do
    test "vanilla: every release, manifest order" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest
      })

      assert {:ok, ["26.1.2", "1.21.11"]} = Versions.available_versions(:vanilla)
    end

    test "vanilla: no cap on the number of releases" do
      ids = for minor <- 30..1//-1, do: "1.#{minor}"

      releases =
        Enum.map(
          ids,
          &%{"id" => &1, "type" => "release", "url" => "https://piston-meta.example/#{&1}.json"}
        )

      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => %{"versions" => releases}
      })

      assert {:ok, ^ids} = Versions.available_versions(:vanilla)
    end

    test "paper: newest-first, only versions with a STABLE build" do
      stub_paper(
        %{
          "26.4.1" => [],
          "1.21.11" => [stable_build(133)],
          "1.20.1" => [stable_build(7)],
          "1.19.4" => [stable_build(3)]
        },
        ["26.4.1", "1.21.11", "1.20.1", "1.19.4"]
      )

      assert {:ok, ["1.21.11", "1.20.1", "1.19.4"]} = Versions.available_versions(:paper)
    end

    test "paper: stops at 20 stable versions" do
      ids = for minor <- 30..1//-1, do: "1.#{minor}"
      stub_paper(Map.new(ids, &{&1, [stable_build(1)]}), ids)

      assert {:ok, versions} = Versions.available_versions(:paper)
      assert versions == Enum.take(ids, 20)
    end

    test "paper: a failing build lookup surfaces an error" do
      Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
        case conn.request_path do
          "/v3/projects/paper/versions" ->
            Req.Test.json(conn, %{"versions" => [paper_version_entry("1.21.11")]})

          _ ->
            Plug.Conn.send_resp(conn, 500, "boom")
        end
      end)

      assert {:error, message} = Versions.available_versions(:paper)
      assert message =~ "500"
    end
  end

  @meta_1_21_11 %{
    "javaVersion" => %{"majorVersion" => 21},
    "downloads" => %{}
  }

  describe "required_java_major/2" do
    test "vanilla reads javaVersion.majorVersion from version metadata" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest,
        {"piston-meta.example", "/26.1.2.json"} => @meta_26_1_2
      })

      assert {:ok, 25} = Versions.required_java_major(:vanilla, "26.1.2")
    end

    test "paper strips -rcN/-preN to find the vanilla manifest entry" do
      meta = %{"javaVersion" => %{"majorVersion" => 21}, "downloads" => %{}}

      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest,
        {"piston-meta.example", "/1.21.11.json"} => meta
      })

      assert {:ok, 21} = Versions.required_java_major(:paper, "1.21.11-rc2")
    end

    test "paper exact version without suffix resolves via manifest" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest,
        {"piston-meta.example", "/1.21.11.json"} => @meta_1_21_11
      })

      assert {:ok, 21} = Versions.required_java_major(:paper, "1.21.11")
    end

    test "paper candidates last-error-wins when neither candidate is in manifest" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest
      })

      assert {:error, message} = Versions.required_java_major(:paper, "9.9.9-rc1")
      # candidates are ["9.9.9-rc1", "9.9.9"]; last tried is "9.9.9"
      assert message =~ "9.9.9"
    end

    test "unknown version errors mentioning the version" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest
      })

      assert {:error, message} = Versions.required_java_major(:vanilla, "9.9.9")
      assert message =~ "9.9.9"
    end

    test "metadata without javaVersion errors" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest,
        {"piston-meta.example", "/26.1.2.json"} => %{"downloads" => %{}}
      })

      assert {:error, message} = Versions.required_java_major(:vanilla, "26.1.2")
      assert message =~ "javaVersion"
    end
  end

  describe "download_spec/2" do
    test "vanilla carries url and sha1 checksum from the version metadata" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest,
        {"piston-meta.example", "/26.1.2.json"} => @meta_26_1_2
      })

      assert {:ok,
              %{url: "https://piston-data.example/server-26.1.2.jar", checksum: {:sha1, "abc123"}}} =
               Versions.download_spec(:vanilla, "26.1.2")
    end

    test "paper resolves the newest STABLE build with its sha256" do
      stub_paper(%{"1.21.11" => [stable_build(42), stable_build(10)]}, ["1.21.11"])

      assert {:ok, %{url: url, checksum: {:sha256, "sha256-42"}}} =
               Versions.download_spec(:paper, "1.21.11")

      assert url == "https://fill-data.example/paper-42.jar"
    end

    test "paper without a STABLE build errors" do
      stub_paper(%{"26.4.1" => []}, ["26.4.1"])

      assert {:error, message} = Versions.download_spec(:paper, "26.4.1")
      assert message =~ "No stable build"
      assert message =~ "26.4.1"
    end

    test "paper build without a sha256 checksum errors" do
      build = %{"id" => 1, "downloads" => %{"server:default" => %{"url" => "https://x/y.jar"}}}
      stub_paper(%{"1.21.11" => [build]}, ["1.21.11"])

      assert {:error, message} = Versions.download_spec(:paper, "1.21.11")
      assert message =~ "1.21.11"
    end

    test "vanilla metadata without server download errors" do
      stub_routes(%{
        {"launchermeta.mojang.com", "/mc/game/version_manifest.json"} => @manifest,
        {"piston-meta.example", "/26.1.2.json"} => %{"downloads" => %{}}
      })

      assert {:error, message} = Versions.download_spec(:vanilla, "26.1.2")
      assert message =~ "26.1.2"
    end

    test "paper unknown version errors" do
      stub_paper(%{}, [])

      assert {:error, message} = Versions.download_spec(:paper, "0.0.0")
      assert message =~ "0.0.0"
    end
  end
end
