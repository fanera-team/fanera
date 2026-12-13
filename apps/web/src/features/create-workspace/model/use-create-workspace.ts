import type { CreateWorkspaceBody } from '@fanera/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { createWorkspace, workspaceKeys } from '@/entities/workspace'

interface WorkspaceAttempt {
  body: CreateWorkspaceBody
  key: string
}

export function useCreateWorkspace(userId: string, onCreated: () => void) {
  const queryClient = useQueryClient()
  const attempt = useRef<WorkspaceAttempt | null>(null)
  const inFlight = useRef(false)
  const mutation = useMutation({
    mutationFn: ({ body, key }: WorkspaceAttempt) => createWorkspace(body, key),
    retry: false,
    networkMode: 'always',
    onSuccess: async () => {
      attempt.current = null
      const listFilter = { queryKey: workspaceKeys.list(userId), exact: true }
      // An initial list fetch can still be in flight when creation succeeds.
      await queryClient.cancelQueries(listFilter)
      void queryClient.invalidateQueries(listFilter)
      onCreated()
    },
    onSettled: () => {
      inFlight.current = false
    },
  })

  function submit(body: CreateWorkspaceBody) {
    // Block a second submit even before the pending state reaches the button.
    if (inFlight.current) return

    if (attempt.current?.body.name !== body.name) {
      attempt.current = { body, key: crypto.randomUUID() }
    }

    inFlight.current = true
    mutation.mutate(attempt.current)
  }

  function resetError() {
    if (mutation.error && !inFlight.current) mutation.reset()
  }

  return {
    error: mutation.error,
    isPending: mutation.isPending,
    isSubmitting: () => inFlight.current,
    resetError,
    submit,
  }
}
