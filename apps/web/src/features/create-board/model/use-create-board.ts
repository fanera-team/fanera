import type { CreateBoardBody } from '@fanera/contracts'
import { useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { createBoard, refreshBoardList } from '@/entities/board'
import { useGuardedMutation } from '@/shared/lib/hooks/use-guarded-mutation'

interface BoardAttempt {
  body: CreateBoardBody
  key: string
}

export function useCreateBoard(userId: string, workspaceId: string, onCreated: () => void) {
  const queryClient = useQueryClient()
  const attempt = useRef<BoardAttempt | null>(null)
  return useGuardedMutation({
    mutationKey: ['boards', 'create', userId, workspaceId],
    mutationFn: (body: CreateBoardBody) => {
      if (attempt.current?.body.title !== body.title) {
        attempt.current = { body, key: crypto.randomUUID() }
      }
      return createBoard(workspaceId, body, attempt.current.key)
    },
    onSuccess: async () => {
      attempt.current = null
      await refreshBoardList(queryClient, userId, workspaceId)
      onCreated()
    },
  })
}
