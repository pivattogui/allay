import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchModpackVersions, retryInstall, searchModpacks, uploadModpack } from '../lib/api'
import { modpackKeys, serverKeys } from '../lib/queryKeys'

/** Modrinth modpacks a dedicated server can run, a page at a time. */
export function useModpackSearch(query: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: modpackKeys.search(query),
    queryFn: ({ pageParam }) => searchModpacks(query, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.offset + lastPage.hits.length
      return lastPage.hits.length > 0 && nextOffset < lastPage.total ? nextOffset : undefined
    },
    enabled,
  })
}

export function useModpackVersions(projectId: string | null) {
  return useQuery({
    queryKey: modpackKeys.versions(projectId ?? ''),
    queryFn: () => fetchModpackVersions(projectId ?? ''),
    enabled: !!projectId,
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
    onSettled: () => queryClient.invalidateQueries({ queryKey: serverKeys.all }),
  })
}
