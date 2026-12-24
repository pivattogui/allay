defmodule Allay.Minecraft.DownloadTest do
  use ExUnit.Case, async: true

  alias Allay.Minecraft.Download

  @body "PK\x03\x04 pretend this is a jar"

  setup do
    dir = Path.join(System.tmp_dir!(), "download-#{System.unique_integer([:positive])}")
    on_exit(fn -> File.rm_rf!(dir) end)

    Req.Test.stub(Allay.Minecraft.APIStub, fn conn ->
      conn
      |> Plug.Conn.put_resp_content_type("application/zip")
      |> Plug.Conn.send_resp(200, @body)
    end)

    %{destination: Path.join([dir, "plugins", "x.jar"])}
  end

  defp digest(algorithm, body), do: :crypto.hash(algorithm, body) |> Base.encode16(case: :lower)

  test "writes the raw body once the sha512 matches", %{destination: destination} do
    assert :ok =
             Download.fetch_verified(
               "https://cdn.example/x.jar",
               destination,
               {:sha512, digest(:sha512, @body)}
             )

    assert File.read!(destination) == @body
    refute File.exists?(destination <> ".part")
  end

  test "accepts an upper-case sha1", %{destination: destination} do
    expected = :sha |> digest(@body) |> String.upcase()

    assert :ok =
             Download.fetch_verified("https://cdn.example/x.jar", destination, {:sha1, expected})
  end

  test "a digest mismatch leaves nothing on disk", %{destination: destination} do
    assert {:error, message} =
             Download.fetch_verified("https://cdn.example/x.jar", destination, {:sha512, "00"})

    assert message =~ "does not match its published sha512"
    refute File.exists?(destination)
    refute File.exists?(destination <> ".part")
  end

  test "a failed status leaves nothing on disk", %{destination: destination} do
    Req.Test.stub(Allay.Minecraft.APIStub, &Plug.Conn.send_resp(&1, 404, "missing"))

    assert {:error, message} =
             Download.fetch_verified("https://cdn.example/x.jar", destination, {:sha512, "00"})

    assert message =~ "status 404"
    refute File.exists?(destination)
  end
end
