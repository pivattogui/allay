defmodule Allay.Minecraft.UserAgent do
  @moduledoc """
  User-Agent sent to Mojang and PaperMC. PaperMC's Fill API rejects or
  rate-limits clients that do not identify themselves with a contact URL.
  """

  @contact_url "https://github.com/pivattogui/allay"

  def value do
    "Allay/#{Application.spec(:allay, :vsn)} (+#{@contact_url})"
  end
end
