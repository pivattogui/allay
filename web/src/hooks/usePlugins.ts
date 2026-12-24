import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchPlugins, installPlugin, removePlugin, searchPlugins, setPluginEnabled, updatePlugin } from '../lib/api'
import { serverKeys } from '../lib/queryKeys'

export function usePlugins(serverId: string) {
  return useQuery({
    queryKey: serverKeys.plugins(serverId),
    queryFn: () => fetchPlugins(serverId),
    enabled: !!serverId,
  })
}

/** Modrinth plugins that run on the server, a page at a time. */
export function usePluginSearch(serverId: string, query: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: serverKeys.pluginSearch(serverId, query),
    queryFn: ({ pageParam }) => searchPlugins(serverId, query, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.offset + lastPage.hits.length
      return lastPage.hits.length > 0 && nextOffset < lastPage.total ? nextOffset : undefined
    },
    enabled: enabled && !!serverId,
  })
}

function usePluginMutation<TVariables, TResult>(
  serverId: string,
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: serverKeys.plugins(serverId) }),
  })
}

export function useInstallPlugin(serverId: string) {
  return usePluginMutation(serverId, (projectId: string) => installPlugin(serverId, projectId))
}

export function useUpdatePlugin(serverId: string) {
  return usePluginMutation(serverId, (filename: string) => updatePlugin(serverId, filename))
}

export function useSetPluginEnabled(serverId: string) {
  return usePluginMutation(serverId, ({ filename, enabled }: { filename: string; enabled: boolean }) =>
    setPluginEnabled(serverId, filename, enabled),
  )
}

export function useRemovePlugin(serverId: string) {
  return usePluginMutation(serverId, (filename: string) => removePlugin(serverId, filename))
}
