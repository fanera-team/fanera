import type { LoginBody, RegisterBody, UserPublic } from '@fanera/contracts'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, login, logout, register } from '@/shared/api'
import { toast } from '@/shared/components/ui'
import { useAuthCooldownStore } from './auth-cooldown-store'
import { authQueryKey } from './auth-query'

const credentialsMutationKey = ['auth', 'credentials'] as const

function useCredentialsMutation<Body>(mutationFn: (body: Body) => Promise<UserPublic>) {
  const queryClient = useQueryClient()
  const pending = useIsMutating({ mutationKey: credentialsMutationKey }) > 0
  const retryAt = useAuthCooldownStore((state) => state.retryAt)

  useEffect(() => {
    if (!retryAt) return

    let timer: ReturnType<typeof setTimeout>
    const scheduleExpiry = () => {
      const delay = Math.min(Math.max(0, retryAt - Date.now()), 2_147_483_647)
      timer = setTimeout(() => {
        if (Date.now() < retryAt) scheduleExpiry()
        else
          useAuthCooldownStore.setState((state) =>
            state.retryAt === retryAt ? { retryAt: 0 } : state,
          )
      }, delay)
    }

    scheduleExpiry()
    return () => clearTimeout(timer)
  }, [retryAt])

  const mutation = useMutation({
    mutationKey: credentialsMutationKey,
    mutationFn,
    onSuccess: (user) => queryClient.setQueryData(authQueryKey, user),
    onError: (error) => {
      if (error instanceof ApiError && error.retryAt !== null && error.retryAt > Date.now()) {
        useAuthCooldownStore.setState({ retryAt: error.retryAt })
      }
    },
    gcTime: 0,
    networkMode: 'always',
  })

  return {
    error: mutation.error,
    isRateLimited: retryAt > 0,
    isSubmitting: mutation.isPending,
    isSubmitDisabled: pending || retryAt > 0,
    submit(body: Body) {
      const { retryAt: deadline } = useAuthCooldownStore.getState()
      if (
        queryClient.isMutating({ mutationKey: credentialsMutationKey }) ||
        deadline > Date.now()
      ) {
        return
      }
      mutation.mutate(body)
    },
  }
}

export function useLoginMutation() {
  return useCredentialsMutation(async (body: LoginBody) => (await login(body)).user)
}

export function useRegisterMutation() {
  return useCredentialsMutation(async (body: RegisterBody) => (await register(body)).user)
}

export function useLogoutMutation() {
  const queryClient = useQueryClient()
  const { t } = useTranslation('errors')
  return useMutation({
    mutationFn: (options: Parameters<typeof logout>[0]) => logout(options),
    onError: () => {
      toast.error(t('SIGN_OUT_FAILED'))
    },
    onSuccess: () => queryClient.setQueryData(authQueryKey, null),
    networkMode: 'always',
  })
}
