import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { CreateBoardDialog } from '@/features/create-board'
import { Button } from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'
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
        <div className="bg-card border-border min-h-74 sm:min-h-98 flex flex-col border-y">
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
