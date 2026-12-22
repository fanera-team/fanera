import { QueryClient } from '@tanstack/react-query'
import { subscribeToSessionExpiry, subscribeToUserRefresh } from '@/shared/api'
import { currentUserQueryKey } from '@/entities/user'

export const queryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: 'always' },
  },
})

subscribeToSessionExpiry(() => queryClient.setQueryData(currentUserQueryKey, null))
// Обновляем пользователя в Query-кэше, чтобы потребители не использовали данные прошлой сессии.
subscribeToUserRefresh((user) => queryClient.setQueryData(currentUserQueryKey, user))
