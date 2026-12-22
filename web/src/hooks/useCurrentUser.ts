import { useQuery } from '@tanstack/react-query'
import { checkAuthMe } from '../lib/api'
import { authKeys } from '../lib/queryKeys'

export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: async () => (await checkAuthMe()).user,
    staleTime: 5 * 60 * 1000,
  })
}
