const MB_PER_GB = 1024

function trimDecimal(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '')
}

/** "512 MB", "6 GB", "3.1 GB" */
export function formatMemoryMb(mb: number): string {
  if (mb < MB_PER_GB) return `${Math.round(mb)} MB`
  return `${trimDecimal(Math.round((mb / MB_PER_GB) * 10) / 10)} GB`
}

/** The GB figure alone, for "19 of 32 GB". */
export function gigabytes(mb: number): string {
  return trimDecimal(Math.round((mb / MB_PER_GB) * 10) / 10)
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / 1024 ** exponent
  return `${exponent === 0 ? value : value.toFixed(1)} ${units[exponent]}`
}

/** "3d 4h 12m", "11h 2m", "18s" */
export function formatUptime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m`
  return `${seconds}s`
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Local wall-clock time, "14:05:33". */
export function formatClock(timestamp: string | Date): string {
  const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp
  if (Number.isNaN(date.getTime())) return '--:--:--'
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** Local date and time in ISO order, "2026-12-21 14:32". */
export function formatDateTime(timestamp: string): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Short modified time for file rows: "14:15" today, "Dec 20" otherwise. */
export function formatShortDate(timestamp: string): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '—'
  const now = new Date()
  if (date.toDateString() === now.toDateString()) return `${pad(date.getHours())}:${pad(date.getMinutes())}`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const compactNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** "950", "12K", "3.3M" */
export function formatCompactNumber(value: number): string {
  return compactNumber.format(value)
}

const serverTypeNames: Record<string, string> = {
  vanilla: 'Vanilla',
  paper: 'Paper',
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
}

export function formatServerType(type: string): string {
  return serverTypeNames[type] ?? type.charAt(0).toUpperCase() + type.slice(1)
}
