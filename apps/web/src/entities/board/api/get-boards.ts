import { boardListSchema, type BoardList } from '@fanera/contracts'
import { apiRequest } from '@/shared/api'

export async function getBoards(
  workspaceId: string,
  { cursor, signal }: { cursor: string | null; signal: AbortSignal },
): Promise<BoardList> {
  const path = `/workspaces/${encodeURIComponent(workspaceId)}/boards`
  const search = cursor === null ? '' : `?${new URLSearchParams({ cursor })}`
  const response = await apiRequest(`${path}${search}`, { method: 'GET', signal })

  return boardListSchema.parse(await response.json())
}
