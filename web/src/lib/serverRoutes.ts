import { matchPath } from 'react-router-dom'

export const serverSections = ['console', 'plugins', 'backups', 'files', 'settings'] as const
export type ServerSection = (typeof serverSections)[number]

export function isServerSection(value: string | null | undefined): value is ServerSection {
  return serverSections.includes(value as ServerSection)
}

/** Only Paper runs Bukkit-family plugins. */
export function hasPlugins(serverType: string): boolean {
  return serverType === 'paper'
}

export function serverPath(id: string, section: ServerSection = 'console'): string {
  return `/servers/${id}/${section}`
}

/** The server id and section a pathname points at, or null outside a server. */
export function matchServerPath(pathname: string): { id: string; section: ServerSection } | null {
  const match = matchPath('/servers/:id/:section?/*', pathname)
  const id = match?.params.id
  if (!id || id === 'new') return null
  const section = match.params.section
  return { id, section: isServerSection(section) ? section : 'console' }
}
