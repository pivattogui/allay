export interface PluginProject {
  id: string
  slug: string
  title: string
  iconUrl: string | null
}

export interface PluginUpdate {
  versionId: string
  versionNumber: string
}

/** A jar in the server's plugins/ folder. A disabled one ends in `.jar.disabled`. */
export interface InstalledPlugin {
  filename: string
  enabled: boolean
  sizeBytes: number
  name: string
  version: string | null
  /** The Modrinth project the jar was found in, by its hash; null for jars Modrinth does not know. */
  project: PluginProject | null
  update: PluginUpdate | null
}

export interface PluginList {
  plugins: InstalledPlugin[]
  /** False when Modrinth could not be reached: projects and updates are then unknown. */
  catalogAvailable: boolean
}

export interface PluginSearchHit {
  projectId: string
  slug: string
  title: string
  description: string
  author: string
  iconUrl: string | null
  downloads: number
}

export interface PluginSearchPage {
  hits: PluginSearchHit[]
  total: number
  offset: number
}

export interface PluginChangeResult {
  needsRestart: boolean
}

export interface PluginInstallResult extends PluginChangeResult {
  /** File names written to plugins/, the requested plugin first, then what it requires. */
  installed: string[]
}
