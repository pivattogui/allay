export type ModLoader = 'fabric' | 'forge' | 'neoforge'

export interface ModpackSearchHit {
  projectId: string
  slug: string
  title: string
  description: string
  author: string
  iconUrl: string | null
  downloads: number
  loaders: ModLoader[]
}

export interface ModpackSearchPage {
  hits: ModpackSearchHit[]
  total: number
  offset: number
}

export interface ModpackVersion {
  id: string
  name: string
  versionNumber: string
  versionType: 'release' | 'beta' | 'alpha'
  gameVersions: string[]
  loaders: ModLoader[]
  publishedAt: string
  /** The size of the .mrpack download. */
  sizeBytes: number | null
}

/** What an uploaded .mrpack holds, read before the server is created. */
export interface ModpackUpload {
  importId: string
  name: string | null
  versionNumber: string | null
  minecraftVersion: string
  loader: ModLoader
  loaderVersion: string
  fileCount: number
  sizeBytes: number
}

/** A modpack install's progress, pushed on the server channel. */
export interface InstallProgress {
  state: 'installing' | 'ready' | 'failed'
  phase: 'downloading' | 'reading' | 'overrides' | 'files' | 'loader' | 'finishing' | null
  message: string | null
  done: number | null
  total: number | null
  error: string | null
}
