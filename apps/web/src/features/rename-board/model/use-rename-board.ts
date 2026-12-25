import type { UpdateBoardBody } from '@fanera/contracts'
import { useQueryClient } from '@tanstack/react-query'
import { refreshBoardList, updateBoard } from '@/entities/board'
import { useGuardedMutation } from '@/shared/lib/hooks/use-guarded-mutation'

export function useRenameBoard(
  userId: string,
  workspaceId: string,
  boardId: string,
  onRenamed: () => void,
) {
  const queryClient = useQueryClient()
  return useGuardedMutation({
    mutationKey: ['boards', 'rename', userId, boardId],
    mutationFn: (body: UpdateBoardBody) => updateBoard(boardId, body),
    onSuccess: async () => {
      await refreshBoardList(queryClient, userId, workspaceId)
      onRenamed()
    },
  })
}
