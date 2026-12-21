import { useQuery } from '@tanstack/react-query'
import { fetchSystemInfo } from '../lib/api'
import { systemKeys } from '../lib/queryKeys'

// Backend validation caps a server at 32 GiB regardless of host memory.
export const SERVER_RAM_LIMIT_MB = 32768

export function useSystemInfo() {
  return useQuery({
    queryKey: systemKeys.info,
    queryFn: fetchSystemInfo,
    staleTime: 5 * 60 * 1000,
  })
}

// The RAM a single server may be given: the host's memory (or the container
// limit) when known, never above the backend limit.
export function maxServerRamMb(totalRamMb: number | null | undefined): number {
  if (!totalRamMb) return SERVER_RAM_LIMIT_MB
  return Math.min(totalRamMb, SERVER_RAM_LIMIT_MB)
}
