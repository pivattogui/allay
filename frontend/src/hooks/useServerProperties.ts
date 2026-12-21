import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchProperties, fetchRawProperties, updateProperties, updateRawProperties } from '../lib/api'
import { serverKeys } from '../lib/queryKeys'

export function useServerProperties(serverId: string) {
  return useQuery({
    queryKey: serverKeys.properties(serverId),
    queryFn: () => fetchProperties(serverId),
    enabled: !!serverId,
  })
}

export function useUpdateServerProperties(serverId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (properties: Record<string, string>) => updateProperties(serverId, properties),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serverKeys.properties(serverId) })
    },
  })
}

export function useRawServerProperties(serverId: string) {
  return useQuery({
    queryKey: serverKeys.rawProperties(serverId),
    queryFn: () => fetchRawProperties(serverId),
    enabled: !!serverId,
  })
}

export function useUpdateRawServerProperties(serverId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (content: string) => updateRawProperties(serverId, content),
    onSuccess: () => {
      // A server-port edit moves the server's port too, so the list and the
      // config view are refreshed along with both properties views.
      queryClient.invalidateQueries({ queryKey: serverKeys.all })
      queryClient.invalidateQueries({ queryKey: ['serverConfig', serverId] })
    },
  })
}
