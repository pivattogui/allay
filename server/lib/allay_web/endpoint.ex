defmodule AllayWeb.Endpoint do
  use Phoenix.Endpoint, otp_app: :allay

  # The session will be stored in the cookie and signed,
  # this means its contents can be read but not tampered with.
  # Set :encryption_salt if you would also like to encrypt it.
  @session_options [
    store: :cookie,
    key: "_allay_key",
    signing_salt: "Af17Nw9U",
    same_site: "Lax"
  ]

  socket "/live", Phoenix.LiveView.Socket,
    websocket: [connect_info: [session: @session_options]],
    longpoll: [connect_info: [session: @session_options]]

  socket "/socket", AllayWeb.UserSocket, websocket: true, longpoll: false

  # The release image copies the frontend build into priv/static. Unmatched
  # browser routes fall through to AllayWeb.SPAController.
  plug Plug.Static,
    at: "/",
    from: :allay,
    only: AllayWeb.static_paths()

  # Code reloading can be explicitly enabled under the
  # :code_reloader configuration of your endpoint.
  if code_reloading? do
    plug Phoenix.CodeReloader
    plug Phoenix.Ecto.CheckRepoStatus, otp_app: :allay
  end

  plug Phoenix.LiveDashboard.RequestLogger,
    param_key: "request_logger",
    cookie_key: "request_logger"

  plug Plug.RequestId
  plug Plug.Telemetry, event_prefix: [:phoenix, :endpoint]

  plug Plug.Parsers,
    parsers: [:urlencoded, :multipart, :json],
    pass: ["*/*"],
    # Raw file and import controllers enforce the same limit while streaming;
    # this cap applies it consistently to bodies handled by Plug.Parsers.
    length: Application.compile_env(:allay, :max_upload_bytes, 25 * 1024 * 1024 * 1024),
    json_decoder: Phoenix.json_library()

  plug Plug.MethodOverride
  plug Plug.Head
  plug Plug.Session, @session_options
  plug AllayWeb.Router
end
