export interface ServerStatus {
  state: 'stopped' | 'starting' | 'running' | 'stopping' | 'crashed'
  uptime?: number
  players?: number
  maxPlayers?: number
  lastError?: string
}

export interface Server {
  id: string
  name: string
  type: string
  version: string
  port: number
  ramMinMb: number
  ramMaxMb: number
  status: ServerStatus
}

export interface ServerMetrics {
  cpu: number
  memory: number
  tps?: number
  players?: number
}

export interface LogEntry {
  timestamp: string
  level: string
  message: string
}

export interface Backup {
  id: string
  filename: string
  sizeBytes: number
  type: 'manual' | 'scheduled' | 'pre-import' | 'pre-migration'
  status: 'pending' | 'completed' | 'failed'
  // Null for backups taken before Allay recorded the software that wrote them.
  serverType: string | null
  serverVersion: string | null
  createdAt: string
}

/** A completed backup of any server, offered as the source of a new server. */
export interface SourceBackup extends Backup {
  serverId: string
  serverName: string
}
