import type { LoginBody, RegisterBody, UserPublic } from '@fanera/contracts'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, login, logout, register } from '@/shared/api'
import { toast } from '@/shared/components/ui'
import { authQueryKey } from './auth-query'

const credentialsMutationKey = ['auth', 'credentials'] as const
const retryAtQueryKey = ['auth', 'retryAt'] as const

function useCredentialsMutation<Body>(mutationFn: (body: Body) => Promise<UserPublic>) {
  const queryClient = useQueryClient()
  const pending = useIsMutating({ mutationKey: credentialsMutationKey }) > 0
  const { data: retryAt } = useQuery({
    queryKey: retryAtQueryKey,
    queryFn: () => 0,
    initialData: 0,
    enabled: false,
    gcTime: Infinity,
  })

  useEffect(() => {
    if (!retryAt) return

    let timer: ReturnType<typeof setTimeout>
    const scheduleExpiry = () => {
      const delay = Math.min(Math.max(0, retryAt - Date.now()), 2_147_483_647)
      timer = setTimeout(() => {
        if (Date.now() < retryAt) scheduleExpiry()
        else
          queryClient.setQueryData<number>(retryAtQueryKey, (current) =>
            current === retryAt ? 0 : current,
          )
      }, delay)
    }

    scheduleExpiry()
    return () => clearTimeout(timer)
  }, [queryClient, retryAt])

  const mutation = useMutation({
    mutationKey: credentialsMutationKey,
    mutationFn,
    onSuccess: (user) => queryClient.setQueryData(authQueryKey, user),
    onError: (error) => {
      if (error instanceof ApiError && error.retryAt !== null && error.retryAt > Date.now()) {
        queryClient.setQueryData(retryAtQueryKey, error.retryAt)
      }
    },
    gcTime: 0,
    networkMode: 'always',
  })

  return {
    error: mutation.error,
    isRateLimited: retryAt > 0,
    isSubmitDisabled: pending || retryAt > 0,
    submit(body: Body) {
      const deadline = queryClient.getQueryData<number>(retryAtQueryKey) ?? 0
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
    onSettled: () => queryClient.setQueryData(authQueryKey, null),
    networkMode: 'always',
  })
}
