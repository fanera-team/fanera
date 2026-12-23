import type { UpdateBoardBody } from '@fanera/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { refreshBoardList, updateBoard } from '@/entities/board'

export function useRenameBoard(
  userId: string,
  workspaceId: string,
  boardId: string,
  onRenamed: () => void,
) {
  const queryClient = useQueryClient()
  const mutationKey = ['boards', 'rename', userId, boardId] as const
  const mutationFilter = { mutationKey, exact: true }
  const mutation = useMutation({
    mutationKey,
    mutationFn: (body: UpdateBoardBody) => updateBoard(boardId, body),
    onSuccess: async () => {
      await refreshBoardList(queryClient, userId, workspaceId)
      onRenamed()
    },
  })

  function submit(body: UpdateBoardBody) {
    if (!queryClient.isMutating(mutationFilter)) mutation.mutate(body)
  }

  function resetError() {
    if (mutation.error && !queryClient.isMutating(mutationFilter)) mutation.reset()
  }

  return { submit, resetError, error: mutation.error, isPending: mutation.isPending }
}
