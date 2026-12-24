defmodule Allay.Minecraft.Request do
  @moduledoc """
  Requests to Mojang, PaperMC, Modrinth and the mod loaders' hosts. Each
  carries Allay's User-Agent, which PaperMC and Modrinth ask clients for, and
  goes to the `Req.Test` stub when `:minecraft_req_options` names one.
  """

  alias Allay.Minecraft.UserAgent

  @spec new(keyword()) :: Req.Request.t()
  def new(options) do
    options
    |> Req.new()
    |> Req.Request.put_header("user-agent", UserAgent.value())
    |> Req.merge(Application.get_env(:allay, :minecraft_req_options, []))
  end

  @doc "GETs `url` and answers its body, or a message naming the URL."
  @spec get(String.t(), keyword()) :: {:ok, term()} | {:error, String.t()}
  def get(url, options \\ []) do
    case [url: url] |> Keyword.merge(options) |> new() |> Req.get() do
      {:ok, %{status: 200, body: body}} -> {:ok, body}
      {:ok, %{status: status}} -> {:error, "Request to #{url} failed with status #{status}"}
      {:error, exception} -> {:error, "Request to #{url} failed: #{Exception.message(exception)}"}
    end
  end
end
