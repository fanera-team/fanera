import { workspaceListSchema, type WorkspaceList } from '@fanera/contracts'
import { apiRequest } from '@/shared/api'

export async function getWorkspaces(signal?: AbortSignal): Promise<WorkspaceList> {
  const response = await apiRequest('/workspaces', { method: 'GET', signal })
  return workspaceListSchema.parse(await response.json())
}
