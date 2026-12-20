import type { CreateWorkspaceBody, Workspace } from '@fanera/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { createWorkspace, workspaceKeys } from '@/entities/workspace'

interface WorkspaceAttempt {
  body: CreateWorkspaceBody
  key: string
}

export function useCreateWorkspace(userId: string, onCreated: (workspace: Workspace) => void) {
  const queryClient = useQueryClient()

  const attempt = useRef<WorkspaceAttempt | null>(null)
  const mutationKey = ['workspaces', 'create', userId] as const
  const mutationFilter = { mutationKey, exact: true }

  const mutation = useMutation({
    mutationKey,
    mutationFn: ({ body, key }: WorkspaceAttempt) => createWorkspace(body, key),
    onSuccess: async (workspace) => {
      attempt.current = null
      const listFilter = { queryKey: workspaceKeys.list(userId), exact: true }
      // An initial list fetch can still be in flight when creation succeeds.
      await queryClient.cancelQueries(listFilter)
      void queryClient.invalidateQueries(listFilter)
      onCreated(workspace)
    },
  })

  function submit(body: CreateWorkspaceBody) {
    // Block a second submit even before the pending state reaches the button.
    if (queryClient.isMutating(mutationFilter)) return

    if (attempt.current?.body.name !== body.name) {
      attempt.current = { body, key: crypto.randomUUID() }
    }

    mutation.mutate(attempt.current)
  }

  function resetError() {
    if (mutation.error && !queryClient.isMutating(mutationFilter)) mutation.reset()
  }

  return {
    error: mutation.error,
    isPending: mutation.isPending,
    resetError,
    submit,
  }
}
