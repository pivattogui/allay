defmodule AllayWeb.ServerPluginJSON do
  @moduledoc "Wire shapes for a Paper server's plugins and the Modrinth catalogue."

  def index(%{plugins: plugins, catalog_available: catalog_available?}) do
    %{plugins: Enum.map(plugins, &plugin/1), catalogAvailable: catalog_available?}
  end

  def search(%{hits: hits, total: total, offset: offset}) do
    %{hits: Enum.map(hits, &hit/1), total: total, offset: offset}
  end

  def installed(%{installed: filenames, needs_restart: needs_restart?}) do
    %{installed: filenames, needsRestart: needs_restart?}
  end

  defp plugin(plugin) do
    %{
      filename: plugin.filename,
      enabled: plugin.enabled,
      sizeBytes: plugin.size_bytes,
      name: plugin.name,
      version: plugin.version,
      project: plugin.project && project(plugin.project),
      update:
        plugin.update &&
          %{versionId: plugin.update.version_id, versionNumber: plugin.update.version_number}
    }
  end

  defp project(project) do
    %{id: project.id, slug: project.slug, title: project.title, iconUrl: project.icon_url}
  end

  defp hit(hit) do
    %{
      projectId: hit.project_id,
      slug: hit.slug,
      title: hit.title,
      description: hit.description,
      author: hit.author,
      iconUrl: hit.icon_url,
      downloads: hit.downloads
    }
  end
end
