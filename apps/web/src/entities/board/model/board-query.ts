import { queryOptions, skipToken } from '@tanstack/react-query'
import { getBoard } from '../api/get-board'

export function boardQueryOptions(userId: string, boardId: string | null) {
  return queryOptions({
    queryKey: ['boards', 'detail', userId, boardId] as const,
    queryFn: boardId === null ? skipToken : ({ signal }) => getBoard(boardId, signal),
    retry: false,
  })
}
