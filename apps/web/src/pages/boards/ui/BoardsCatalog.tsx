import { useTranslation } from 'react-i18next'
import { CreateBoardDialog } from '@/features/create-board'
import { Button } from '@/shared/components/ui'
import { cn } from '@/shared/lib/utils'
import { useBoardsCatalog } from '../model/use-boards-catalog'
import { BoardsCatalogContent } from './BoardsCatalogContent'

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
  const { t } = useTranslation('ui')
  const { workspace, canCreate, content, workspaceRetry, refreshRetry } = useBoardsCatalog(
    userId,
    workspaceId,
  )
  const showsBoardList = !content.isNotFound && content.hasData && !content.isEmpty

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
      <div className="mt-8 gap-4 sm:mt-10 grid grid-cols-1">
        {workspaceRetry && (
          <CatalogRetryNotice
            message={t('workspaces.errorTitle')}
            retryLabel={t('boards.retryWorkspaces')}
            {...workspaceRetry}
          />
        )}
        {refreshRetry && (
          <CatalogRetryNotice
            message={t('boards.refreshError')}
            retryLabel={t('boards.retryRefresh')}
            {...refreshRetry}
          />
        )}
        <div
          className={cn(
            'bg-card border-border flex flex-col border-y',
            !showsBoardList && 'min-h-74 sm:min-h-98',
          )}
        >
          <BoardsCatalogContent
            content={content}
            canCreate={canCreate}
            userId={userId}
            workspaceId={workspaceId}
          />
        </div>
      </div>
    </section>
  )
}
