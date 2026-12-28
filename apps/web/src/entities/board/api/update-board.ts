import { boardSchema, type Board, type UpdateBoardBody } from '@fanera/contracts'
import { apiRequest } from '@/shared/api'

export async function updateBoard(boardId: string, body: UpdateBoardBody): Promise<Board> {
  const response = await apiRequest(`/boards/${encodeURIComponent(boardId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  return boardSchema.parse(await response.json())
}
