export const serverKeys = {
  all: ['servers'] as const,
  detail: (id: string) => ['servers', id] as const,
  backups: (id: string) => ['servers', id, 'backups'] as const,
  properties: (id: string) => ['servers', id, 'properties'] as const,
  rawProperties: (id: string) => ['servers', id, 'properties', 'raw'] as const,
  plugins: (id: string) => ['servers', id, 'plugins'] as const,
  // Outside `plugins` so installing does not refetch every search page.
  pluginSearch: (id: string, query: string) => ['servers', id, 'plugin-search', query] as const,
}

export const authKeys = {
  status: ['auth', 'status'] as const,
  me: ['auth', 'me'] as const,
}

export const backupKeys = {
  completed: ['backups', 'completed'] as const,
}

export const modpackKeys = {
  search: (query: string) => ['modpacks', 'search', query] as const,
  versions: (projectId: string) => ['modpacks', projectId, 'versions'] as const,
}

export const systemKeys = {
  info: ['system', 'info'] as const,
}
