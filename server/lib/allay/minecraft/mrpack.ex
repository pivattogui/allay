defmodule Allay.Minecraft.Mrpack do
  @moduledoc """
  Reads Modrinth modpacks (`.mrpack`, format described at
  https://support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack).

  A pack is a zip holding `modrinth.index.json`, which names the Minecraft
  and loader versions and lists files to download with their sha1/sha512
  and the side they run on, plus `overrides/` and `server-overrides/`
  folders copied over the server, in that order.

  Everything a pack could use to write outside the server directory or to
  make Allay fetch from an arbitrary host is rejected before anything is
  written: paths must stay relative and inside, and downloads must come from
  the hosts Modrinth itself allows.
  """

  @index ~c"modrinth.index.json"
  @loader_dependencies %{
    "fabric-loader" => "fabric",
    "forge" => "forge",
    "neoforge" => "neoforge"
  }
  @allowed_hosts ~w(cdn.modrinth.com github.com raw.githubusercontent.com gitlab.com)
  @override_dirs ["overrides/", "server-overrides/"]
  # A sanity bound against a zip whose entries inflate far past any real pack.
  @max_override_bytes 8 * 1024 * 1024 * 1024

  @type server_file :: %{
          path: String.t(),
          url: String.t(),
          digest: {:sha512 | :sha1, String.t()},
          size: non_neg_integer() | nil
        }

  @type t :: %{
          name: String.t(),
          version_id: String.t() | nil,
          minecraft_version: String.t(),
          loader: String.t(),
          loader_version: String.t(),
          files: [server_file()]
        }

  @doc """
  Reads and checks a pack's index. `files` holds what a dedicated server
  needs: entries marked `unsupported` on the server are left out.
  """
  @spec read(Path.t()) :: {:ok, t()} | {:error, String.t()}
  def read(path) do
    with {:ok, json} <- read_index(path),
         {:ok, index} <- decode(json),
         :ok <- check_format(index),
         {:ok, minecraft_version, loader, loader_version} <- dependencies(index["dependencies"]),
         {:ok, files} <- server_files(index["files"]) do
      {:ok,
       %{
         name: index["name"],
         version_id: index["versionId"],
         minecraft_version: minecraft_version,
         loader: loader,
         loader_version: loader_version,
         files: files
       }}
    end
  end

  @doc """
  Copies `overrides/` and then `server-overrides/` into `directory`, one
  entry at a time.
  """
  @spec extract_overrides(Path.t(), Path.t()) :: :ok | {:error, String.t()}
  def extract_overrides(path, directory) do
    case :zip.zip_open(String.to_charlist(path), [:memory]) do
      {:ok, handle} ->
        try do
          extract_with(handle, directory)
        after
          :zip.zip_close(handle)
        end

      {:error, reason} ->
        {:error, "The modpack is not a readable zip: #{inspect(reason)}"}
    end
  end

  # Packs exported on Windows can list "mods\\x.jar"; on Linux a backslash is
  # part of the file name, so it is read as the separator it was meant to be.
  defp forward_slashes(path), do: String.replace(path, "\\", "/")

  @doc "Whether `path` stays relative and inside the directory it is joined to."
  @spec safe_path?(term()) :: boolean()
  def safe_path?(path) when is_binary(path) do
    segments = String.split(path, "/")

    path != "" and not String.contains?(path, ["\\", ":", <<0>>]) and
      not Enum.any?(segments, &(&1 in ["", ".", ".."]))
  end

  def safe_path?(_path), do: false

  # ── Index ──────────────────────────────────────────────────────────────────

  defp read_index(path) do
    case :zip.extract(String.to_charlist(path), [:memory, {:file_list, [@index]}]) do
      {:ok, [{@index, json}]} -> {:ok, json}
      {:ok, []} -> {:error, "The file has no modrinth.index.json; is it a .mrpack?"}
      {:error, reason} -> {:error, "The modpack is not a readable zip: #{inspect(reason)}"}
    end
  end

  defp decode(json) do
    case Jason.decode(json) do
      {:ok, %{} = index} -> {:ok, index}
      _invalid -> {:error, "modrinth.index.json is not valid JSON"}
    end
  end

  defp check_format(%{"formatVersion" => 1, "game" => "minecraft"}), do: :ok

  defp check_format(%{"game" => game}) when game != "minecraft",
    do: {:error, "The modpack is for #{inspect(game)}, not Minecraft"}

  defp check_format(index),
    do: {:error, "Unsupported modpack format version #{inspect(index["formatVersion"])}"}

  defp dependencies(%{"quilt-loader" => _version}),
    do: {:error, "Quilt modpacks are not supported; Allay runs Fabric, Forge and NeoForge"}

  defp dependencies(%{"minecraft" => minecraft_version} = dependencies)
       when is_binary(minecraft_version) do
    case Enum.filter(@loader_dependencies, fn {key, _loader} -> is_binary(dependencies[key]) end) do
      [{key, loader}] -> {:ok, minecraft_version, loader, dependencies[key]}
      [] -> {:error, "The modpack does not name a mod loader"}
      _several -> {:error, "The modpack names more than one mod loader"}
    end
  end

  defp dependencies(_dependencies),
    do: {:error, "The modpack does not name its Minecraft version"}

  defp server_files(files) when is_list(files) do
    files
    |> Enum.reject(&(get_in(&1, ["env", "server"]) == "unsupported"))
    |> Enum.reduce_while({:ok, []}, fn file, {:ok, parsed} ->
      case server_file(file) do
        {:ok, server_file} -> {:cont, {:ok, [server_file | parsed]}}
        {:error, _reason} = error -> {:halt, error}
      end
    end)
    |> case do
      {:ok, parsed} -> {:ok, Enum.reverse(parsed)}
      error -> error
    end
  end

  defp server_files(_files), do: {:error, "modrinth.index.json has no file list"}

  defp server_file(%{"path" => raw_path, "downloads" => downloads, "hashes" => hashes} = file)
       when is_binary(raw_path) do
    path = forward_slashes(raw_path)

    with :ok <- check_path(path),
         {:ok, url} <- allowed_download(path, downloads),
         {:ok, digest} <- published_digest(path, hashes) do
      {:ok, %{path: path, url: url, digest: digest, size: file["fileSize"]}}
    end
  end

  defp server_file(_file),
    do: {:error, "A file in modrinth.index.json lacks a path, download or hash"}

  defp check_path(path) do
    if safe_path?(path),
      do: :ok,
      else: {:error, "The modpack lists a file outside the server folder: #{inspect(path)}"}
  end

  defp allowed_download(path, downloads) when is_list(downloads) do
    case Enum.find(downloads, &allowed_url?/1) do
      nil ->
        {:error,
         "#{path} is not hosted on a site Modrinth allows (#{Enum.join(@allowed_hosts, ", ")})"}

      url ->
        {:ok, url}
    end
  end

  defp allowed_download(path, _downloads), do: {:error, "#{path} has no download"}

  defp allowed_url?(url) when is_binary(url) do
    case URI.parse(url) do
      %URI{scheme: "https", host: host} -> host in @allowed_hosts
      _other -> false
    end
  end

  defp allowed_url?(_url), do: false

  defp published_digest(_path, %{"sha512" => sha512}) when is_binary(sha512),
    do: {:ok, {:sha512, sha512}}

  defp published_digest(_path, %{"sha1" => sha1}) when is_binary(sha1), do: {:ok, {:sha1, sha1}}
  defp published_digest(path, _hashes), do: {:error, "#{path} has no sha1 or sha512"}

  # ── Overrides ──────────────────────────────────────────────────────────────

  defp extract_with(handle, directory) do
    with {:ok, entries} <- list_entries(handle),
         overrides = override_entries(entries),
         :ok <- check_overrides(overrides) do
      write_overrides(handle, overrides, directory)
    end
  end

  defp write_overrides(handle, overrides, directory) do
    Enum.reduce_while(overrides, :ok, fn {name, relative, _size}, :ok ->
      case write_override(handle, name, Path.join(directory, relative)) do
        :ok -> {:cont, :ok}
        {:error, _reason} = error -> {:halt, error}
      end
    end)
  end

  defp list_entries(handle) do
    case :zip.zip_list_dir(handle) do
      {:ok, entries} -> {:ok, entries}
      {:error, reason} -> {:error, "Could not list the modpack's files: #{inspect(reason)}"}
    end
  end

  # Ordered so a server-override replaces the override of the same path.
  defp override_entries(entries) do
    for prefix <- @override_dirs,
        {:zip_file, name, info, _comment, _offset, _compressed} <- entries,
        entry = name |> to_string() |> forward_slashes(),
        String.starts_with?(entry, prefix),
        relative = String.replace_prefix(entry, prefix, ""),
        relative != "" and not String.ends_with?(relative, "/") do
      {name, relative, elem(info, 1)}
    end
  end

  defp check_overrides(overrides) do
    total = overrides |> Enum.map(fn {_name, _relative, size} -> size end) |> Enum.sum()

    cond do
      total > @max_override_bytes ->
        {:error, "The modpack's overrides would unpack to more than 8 GiB"}

      bad = Enum.find(overrides, fn {_name, relative, _size} -> not safe_path?(relative) end) ->
        {:error,
         "The modpack overrides a file outside the server folder: #{inspect(elem(bad, 1))}"}

      true ->
        :ok
    end
  end

  defp write_override(handle, name, destination) do
    with {:ok, {_name, content}} <- :zip.zip_get(name, handle),
         :ok <- File.mkdir_p(Path.dirname(destination)),
         :ok <- File.write(destination, content) do
      :ok
    else
      {:error, reason} -> {:error, "Could not unpack #{name}: #{inspect(reason)}"}
    end
  end
end
