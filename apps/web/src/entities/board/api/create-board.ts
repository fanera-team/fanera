import { boardSchema, type Board, type CreateBoardBody } from '@fanera/contracts'
import { apiRequest } from '@/shared/api'

export async function createBoard(
  workspaceId: string,
  body: CreateBoardBody,
  key: string,
): Promise<Board> {
  const response = await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/boards`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
  })

  return boardSchema.parse(await response.json())
}
