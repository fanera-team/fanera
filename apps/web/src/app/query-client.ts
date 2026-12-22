import { QueryClient } from '@tanstack/react-query'
import { subscribeToSessionExpiry } from '@/shared/api'
import { currentUserQueryKey } from '@/entities/user'

export const queryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: 'always' },
  },
})

subscribeToSessionExpiry(() => queryClient.setQueryData(currentUserQueryKey, null))
