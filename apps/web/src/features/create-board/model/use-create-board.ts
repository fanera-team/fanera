import type { CreateBoardBody } from '@fanera/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { createBoard, refreshBoardList } from '@/entities/board'

interface BoardAttempt {
  body: CreateBoardBody
  key: string
}

export function useCreateBoard(userId: string, workspaceId: string, onCreated: () => void) {
  const queryClient = useQueryClient()
  const attempt = useRef<BoardAttempt | null>(null)
  const mutationKey = ['boards', 'create', userId, workspaceId] as const
  const mutationFilter = { mutationKey, exact: true }
  const mutation = useMutation({
    mutationKey,
    networkMode: 'always',
    retry: false,
    mutationFn: ({ body, key }: BoardAttempt) => createBoard(workspaceId, body, key),
    onSuccess: async () => {
      attempt.current = null
      await refreshBoardList(queryClient, userId, workspaceId)
      onCreated()
    },
  })

  function submit(body: CreateBoardBody) {
    if (queryClient.isMutating(mutationFilter)) return

    if (attempt.current?.body.title !== body.title) {
      attempt.current = { body, key: crypto.randomUUID() }
    }

    mutation.mutate(attempt.current)
  }

  function resetError() {
    if (mutation.error && !queryClient.isMutating(mutationFilter)) mutation.reset()
  }

  return { submit, resetError, error: mutation.error, isPending: mutation.isPending }
}
