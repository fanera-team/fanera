import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { boardListOptions } from '@/entities/board'
import { workspaceListOptions } from '@/entities/workspace'
import { CreateBoardDialog } from '@/features/create-board'
import { RenameBoardMenu } from '@/features/rename-board'
import { ApiError } from '@/shared/api'
import { BoardRow, Button, CatalogMessage } from '@/shared/components/ui'
import { boardPath, routes } from '@/shared/config/routes'
import { BoardsCatalogLoading } from './BoardsCatalogLoading'

function CatalogRetryNotice({
  message,
  retryLabel,
  isFetching,
  onRetry,
}: {
  message: string
  retryLabel: string
  isFetching: boolean
  onRetry: () => void
}) {
  return (
    <div className="border-border bg-card gap-3 rounded-md px-4 py-3 flex flex-wrap items-center justify-between border">
      <p role="alert" className="text-muted-foreground text-body">
        {message}
      </p>
      <Button type="button" variant="outline" loading={isFetching} onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  )
}

export function BoardsCatalog({ userId, workspaceId }: { userId: string; workspaceId: string }) {
  const { t, i18n } = useTranslation(['ui', 'errors'])
  const navigate = useNavigate()
  const workspaces = useQuery(workspaceListOptions(userId))
  const query = useInfiniteQuery(boardListOptions(userId, workspaceId))
  const boards = query.data?.pages.flatMap(({ items }) => items) ?? []
  const isNotFound = query.error instanceof ApiError && query.error.status === 404
  const workspace = isNotFound
    ? undefined
    : workspaces.data?.items.find(({ id }) => id === workspaceId)
  const canCreate = workspace?.myRole === 'owner' || workspace?.myRole === 'editor'

  const dateFormatter = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
    day: 'numeric',
    month: 'long',
  })
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)

  function formatBoardUpdate(updatedAt: string) {
    const updated = new Date(updatedAt)
    const day = updated.toDateString()
    if (day === today.toDateString()) return t('boards.updatedToday')
    if (day === yesterday.toDateString()) return t('boards.updatedYesterday')
    return t('boards.updatedAt', { date: dateFormatter.format(updated) })
  }

  let content: ReactNode
  if (isNotFound) {
    content = (
      <p role="alert" className="text-muted-foreground px-4 my-auto text-center">
        {t('errors:NOT_FOUND')}
      </p>
    )
  } else if (query.isPending) {
    content = <BoardsCatalogLoading label={t('boards.loading')} />
  } else if (!query.data) {
    content = (
      <div className="my-auto">
        <CatalogMessage
          role="alert"
          size="l"
          title={t('boards.errorTitle')}
          description={t('boards.errorDescription')}
        >
          <Button
            type="button"
            variant="outline"
            className="min-w-30"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {t('boards.retry')}
          </Button>
        </CatalogMessage>
      </div>
    )
  } else if (boards.length === 0 && !query.hasNextPage) {
    content = canCreate ? (
      <div className="my-auto">
        <CatalogMessage
          role="status"
          size="l"
          title={t('boards.empty')}
          description={t('boards.emptyDescription')}
        />
      </div>
    ) : (
      <p role="status" className="text-section px-4 font-medium my-auto text-center">
        {t('boards.empty')}
      </p>
    )
  } else {
    content = (
      <>
        <ul className="divide-border divide-y">
          {boards.map((board) => (
            <li key={board.id} className="bg-card flex items-center">
              <BoardRow
                variant="catalog"
                className="min-w-0 flex-1"
                title={board.title}
                meta={<time dateTime={board.updatedAt}>{formatBoardUpdate(board.updatedAt)}</time>}
                owner={
                  <>
                    <span className="text-muted-foreground leading-4 block text-[11px]">
                      {t('roles.owner')}
                    </span>
                    <span className="text-foreground block truncate" title={board.owner.name}>
                      {board.owner.name}
                    </span>
                  </>
                }
                onOpen={() => void navigate(boardPath(board.id))}
              />
              {(board.myRole === 'owner' || board.myRole === 'editor') && (
                <RenameBoardMenu
                  key={userId}
                  board={board}
                  userId={userId}
                  workspaceId={workspaceId}
                />
              )}
            </li>
          ))}
        </ul>
        {query.isFetchNextPageError && (
          <p role="alert" className="text-muted-foreground py-3 text-center">
            {t('boards.loadMoreError')}
          </p>
        )}
        {query.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            className="my-4 self-center"
            disabled={query.isFetching}
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage({ cancelRefetch: false })}
          >
            {t('boards.loadMore')}
          </Button>
        )}
      </>
    )
  }

  return (
    <section className="max-w-280 mx-auto">
      <nav
        aria-label={t('boards.breadcrumb')}
        className="text-muted-foreground gap-2 leading-5 font-medium flex items-baseline text-[13px]"
      >
        <Link to={routes.workspaces} className="shrink-0 hover:underline focus-visible:underline">
          {t('workspaces.title')}
        </Link>
        {workspace && (
          <>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="min-w-0 truncate" title={workspace.name}>
              {workspace.name}
            </span>
          </>
        )}
      </nav>
      <div className="mt-6 gap-4 sm:mt-9 flex flex-wrap items-start justify-between">
        <div className="min-w-0 gap-3 grid">
          <h1 className="text-page sm:text-[38px]/[46px] font-semibold">{t('boards.title')}</h1>
          {workspace && (
            <p className="text-subhead text-muted-foreground wrap-anywhere">
              {t('boards.description', { workspace: workspace.name })}
            </p>
          )}
        </div>
        {canCreate && (
          <CreateBoardDialog
            key={`${userId}:${workspaceId}`}
            userId={userId}
            workspaceId={workspaceId}
          />
        )}
      </div>
      <div className="mt-10 gap-4 sm:mt-21 grid">
        {!isNotFound && !workspace && workspaces.isError && (
          <CatalogRetryNotice
            message={t('workspaces.errorTitle')}
            retryLabel={t('boards.retryWorkspaces')}
            isFetching={workspaces.isFetching}
            onRetry={() => void workspaces.refetch({ cancelRefetch: false })}
          />
        )}
        {!isNotFound && query.isRefetchError && (
          <CatalogRetryNotice
            message={t('boards.refreshError')}
            retryLabel={t('boards.retryRefresh')}
            isFetching={query.isFetching}
            onRetry={() => void query.refetch({ cancelRefetch: false })}
          />
        )}
        <div className="bg-card border-border min-h-74 sm:min-h-98 flex flex-col border-y">
          {content}
        </div>
      </div>
    </section>
  )
}
