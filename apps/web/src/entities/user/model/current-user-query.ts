import { useQuery } from '@tanstack/react-query'
import { refreshSession } from '@/shared/api'

export const currentUserQueryKey = ['user', 'current'] as const

export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserQueryKey,
    queryFn: async () => (await refreshSession())?.user ?? null,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}
