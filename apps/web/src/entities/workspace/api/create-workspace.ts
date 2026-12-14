import { workspaceSchema, type CreateWorkspaceBody, type Workspace } from '@fanera/contracts'
import { apiRequest } from '@/shared/api'

export async function createWorkspace(body: CreateWorkspaceBody, key: string): Promise<Workspace> {
  const response = await apiRequest('/workspaces', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
  })

  return workspaceSchema.parse(await response.json())
}
