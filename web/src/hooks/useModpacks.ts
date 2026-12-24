import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchModpackVersions, retryInstall, searchModpacks, uploadModpack } from '../lib/api'
import { modpackKeys, serverKeys } from '../lib/queryKeys'
import { useWebSocketStore } from '../stores'

/** Modrinth modpacks a dedicated server can run: the first page for `query`. */
export function useModpackSearch(query: string) {
  return useQuery({
    queryKey: modpackKeys.search(query),
    queryFn: () => searchModpacks(query),
  })
}

export function useModpackVersions(projectId: string) {
  return useQuery({
    queryKey: modpackKeys.versions(projectId),
    queryFn: () => fetchModpackVersions(projectId),
  })
}

export function useUploadModpack() {
  return useMutation({
    mutationFn: ({ file, onProgress }: { file: File; onProgress?: (percent: number) => void }) =>
      uploadModpack(file, onProgress),
  })
}

export function useRetryInstall(serverId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => retryInstall(serverId),
    // The failed attempt's last step would otherwise show until the new attempt reports.
    onMutate: () => useWebSocketStore.getState().clearInstallProgress(serverId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: serverKeys.all }),
  })
}
