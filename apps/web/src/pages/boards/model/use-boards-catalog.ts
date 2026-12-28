import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { boardListOptions } from '@/entities/board'
import { workspaceListOptions } from '@/entities/workspace'
import { ApiError } from '@/shared/api'

export function useBoardsCatalog(userId: string, workspaceId: string) {
  const workspaces = useQuery(workspaceListOptions(userId))
  const query = useInfiniteQuery(boardListOptions(userId, workspaceId))
  const boards = query.data?.pages.flatMap(({ items }) => items) ?? []
  const isNotFound = query.error instanceof ApiError && query.error.status === 404
  const workspace = isNotFound
    ? undefined
    : workspaces.data?.items.find(({ id }) => id === workspaceId)
  const canCreate = workspace?.myRole === 'owner' || workspace?.myRole === 'editor'

  return {
    workspace,
    canCreate,
    content: {
      boards,
      isNotFound,
      isPending: query.isPending,
      hasData: query.data !== undefined,
      isEmpty: boards.length === 0 && !query.hasNextPage,
      isFetching: query.isFetching,
      retryInitialLoad: () => void query.refetch(),
      pagination: {
        hasNextPage: query.hasNextPage,
        isFetchingNextPage: query.isFetchingNextPage,
        isFetchNextPageError: query.isFetchNextPageError,
        loadMore: () => void query.fetchNextPage({ cancelRefetch: false }),
      },
    },
    workspaceRetry:
      !isNotFound && !workspace && workspaces.isError
        ? {
            isFetching: workspaces.isFetching,
            onRetry: () => void workspaces.refetch({ cancelRefetch: false }),
          }
        : null,
    refreshRetry:
      !isNotFound && query.isRefetchError
        ? {
            isFetching: query.isFetching,
            onRetry: () => void query.refetch({ cancelRefetch: false }),
          }
        : null,
  }
}
