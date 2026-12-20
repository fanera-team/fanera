import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { BoardRow, boardListOptions } from '@/entities/board'
import { workspaceListOptions } from '@/entities/workspace'
import { CreateBoardDialog } from '@/features/create-board'
import { RenameBoardMenu } from '@/features/rename-board'
import { ApiError } from '@/shared/api'
import { Button, CatalogMessage } from '@/shared/components/ui'
import { boardPath } from '@/shared/config/routes'
import { cn } from '@/shared/lib/utils'
import { BoardsCatalogLoading } from './BoardsCatalogLoading'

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

  const showsBoardList =
    !isNotFound && Boolean(query.data) && (boards.length > 0 || query.hasNextPage)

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
            <li key={board.id} className="group/board-row bg-card relative flex items-center">
              <BoardRow
                variant="catalog"
                className="min-w-0 pr-16 group-hover/board-row:bg-muted/40 sm:pr-18 w-full"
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
                  className="right-3 sm:right-6 absolute top-1/2 -translate-y-1/2"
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
      <div className="gap-4 flex flex-wrap items-start justify-between">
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
      <div
        className={cn(
          'bg-card border-border mt-8 sm:mt-10 flex flex-col border-y',
          !showsBoardList && 'min-h-74 sm:min-h-98',
        )}
      >
        {content}
      </div>
    </section>
  )
}
