import { infiniteQueryOptions, type QueryClient } from '@tanstack/react-query'
import { getBoards } from '../api/get-boards'

export function boardListOptions(userId: string, workspaceId: string) {
  return infiniteQueryOptions({
    queryKey: ['boards', 'list', userId, workspaceId] as const,
    queryFn: ({ pageParam, signal }) => getBoards(workspaceId, { cursor: pageParam, signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    retry: false,
  })
}

export async function refreshBoardList(
  queryClient: QueryClient,
  userId: string,
  workspaceId: string,
) {
  const listFilter = { queryKey: boardListOptions(userId, workspaceId).queryKey, exact: true }
  // Replace any list request started before the mutation completed.
  await queryClient.cancelQueries(listFilter)
  void queryClient.invalidateQueries(listFilter)
}
