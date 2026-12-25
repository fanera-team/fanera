import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { expect, it, vi } from 'vitest'
import { useGuardedMutation } from './use-guarded-mutation'

it('blocks concurrent submits with the same key across hooks and allows independent keys', async () => {
  const queryClient = new QueryClient()
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }

  let finishRequest: () => void = () => undefined
  const pendingRequest = new Promise<void>((resolve) => {
    finishRequest = resolve
  })
  const save = vi
    .fn<(title: string) => Promise<void>>()
    .mockReturnValueOnce(pendingRequest)
    .mockResolvedValue(undefined)
  const mutationFn = (title: string) => save(title)
  const { result } = renderHook(
    () => {
      const first = useGuardedMutation({ mutationKey: ['rename', 'board'], mutationFn })
      const duplicate = useGuardedMutation({ mutationKey: ['rename', 'board'], mutationFn })
      const independent = useGuardedMutation({
        mutationKey: ['rename', 'board', 'other'],
        mutationFn,
      })
      return { first, duplicate, independent }
    },
    { wrapper: Wrapper },
  )

  act(() => {
    result.current.first.submit('First title')
    result.current.duplicate.submit('Duplicate title')
    result.current.independent.submit('Other board')
  })
  await waitFor(() => {
    expect(save.mock.calls).toEqual([['First title'], ['Other board']])
  })

  finishRequest()
  await waitFor(() => expect(result.current.first.isPending).toBe(false))
  act(() => result.current.duplicate.submit('Next title'))
  await waitFor(() => expect(save).toHaveBeenLastCalledWith('Next title'))
})
