import type { CreateWorkspaceBody, Workspace } from '@fanera/contracts'
import { useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { createWorkspace, workspaceKeys } from '@/entities/workspace'
import { useGuardedMutation } from '@/shared/lib/hooks/use-guarded-mutation'

interface WorkspaceAttempt {
  body: CreateWorkspaceBody
  key: string
}

export function useCreateWorkspace(userId: string, onCreated: (workspace: Workspace) => void) {
  const queryClient = useQueryClient()

  const attempt = useRef<WorkspaceAttempt | null>(null)
  return useGuardedMutation({
    mutationKey: ['workspaces', 'create', userId],
    mutationFn: (body: CreateWorkspaceBody) => {
      if (attempt.current?.body.name !== body.name) {
        attempt.current = { body, key: crypto.randomUUID() }
      }
      return createWorkspace(body, attempt.current.key)
    },
    onSuccess: async (workspace) => {
      attempt.current = null
      const listFilter = { queryKey: workspaceKeys.list(userId), exact: true }
      // An initial list fetch can still be in flight when creation succeeds.
      await queryClient.cancelQueries(listFilter)
      void queryClient.invalidateQueries(listFilter)
      onCreated(workspace)
    },
  })
}
