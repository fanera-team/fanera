import { useMutation, useQueryClient, type UseMutationOptions } from '@tanstack/react-query'

export function useGuardedMutation<Data, Variables>(
  options: UseMutationOptions<Data, Error, Variables> & { mutationKey: readonly unknown[] },
) {
  const queryClient = useQueryClient()
  const mutation = useMutation(options)
  const filter = { mutationKey: options.mutationKey, exact: true }

  function submit(variables: Variables) {
    if (!queryClient.isMutating(filter)) mutation.mutate(variables)
  }

  function resetError() {
    if (mutation.error && !queryClient.isMutating(filter)) mutation.reset()
  }

  return { submit, resetError, error: mutation.error, isPending: mutation.isPending }
}
