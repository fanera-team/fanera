import type { LoginBody, RegisterBody } from '@fanera/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { login, logout, register } from '@/shared/api'
import { toast } from '@/shared/components/ui'
import { authQueryKey } from './auth-query'

export function useLoginMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: LoginBody) => (await login(body)).user,
    onSuccess: (user) => queryClient.setQueryData(authQueryKey, user),
    gcTime: 0,
    networkMode: 'always',
  })
}

export function useRegisterMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: RegisterBody) => (await register(body)).user,
    onSuccess: (user) => queryClient.setQueryData(authQueryKey, user),
    gcTime: 0,
    networkMode: 'always',
  })
}

export function useLogoutMutation() {
  const queryClient = useQueryClient()
  const { t } = useTranslation('errors')
  return useMutation({
    mutationFn: (options: Parameters<typeof logout>[0]) => logout(options),
    onError: () => {
      toast.error(t('SIGN_OUT_FAILED'))
    },
    onSettled: () => queryClient.setQueryData(authQueryKey, null),
    networkMode: 'always',
  })
}
