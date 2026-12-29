import { boardSchema, type Board } from '@fanera/contracts'
import { apiRequest } from '@/shared/api'

export async function getBoard(boardId: string, signal?: AbortSignal): Promise<Board> {
  const response = await apiRequest(`/boards/${encodeURIComponent(boardId)}`, {
    method: 'GET',
    signal,
  })
  return boardSchema.parse(await response.json())
}
