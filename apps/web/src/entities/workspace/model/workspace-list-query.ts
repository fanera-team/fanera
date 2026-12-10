import { queryOptions } from '@tanstack/react-query'
import { getWorkspaces } from '../api/get-workspaces'

export const workspaceKeys = {
  list: (userId: string) => ['workspaces', 'list', userId] as const,
}

export function workspaceListOptions(userId: string) {
  return queryOptions({
    queryKey: workspaceKeys.list(userId),
    queryFn: ({ signal }) => getWorkspaces(signal),
    retry: false,
  })
}
