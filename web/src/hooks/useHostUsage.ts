import { useServers } from './useServers'
import { useSystemInfo } from './useSystemInfo'

export interface HostUsage {
  serverCount: number
  runningCount: number
  allocatedMb: number
  totalRamMb: number | null
  portsInUse: number
  portCapacity: number | null
}

/** Host-wide facts derived from the server list plus system info. */
export function useHostUsage(): HostUsage {
  const { data: servers = [] } = useServers()
  const { data: systemInfo } = useSystemInfo()
  const portRange = systemInfo?.portRange

  return {
    serverCount: servers.length,
    runningCount: servers.filter((server) => server.status.state === 'running').length,
    allocatedMb: servers.reduce((sum, server) => sum + server.ramMaxMb, 0),
    totalRamMb: systemInfo?.totalRamMb ?? null,
    portsInUse: servers.length,
    portCapacity: portRange ? portRange.max - portRange.min + 1 : null,
  }
}
