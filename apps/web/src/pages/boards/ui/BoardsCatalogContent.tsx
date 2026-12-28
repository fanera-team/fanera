import { useTranslation } from 'react-i18next'
import { Button, CatalogMessage } from '@/shared/components/ui'
import type { useBoardsCatalog } from '../model/use-boards-catalog'
import { BoardsCatalogList } from './BoardsCatalogList'
import { BoardsCatalogLoading } from './BoardsCatalogLoading'

interface BoardsCatalogContentProps {
  content: ReturnType<typeof useBoardsCatalog>['content']
  canCreate: boolean
  userId: string
  workspaceId: string
}

export function BoardsCatalogContent({
  content,
  canCreate,
  userId,
  workspaceId,
}: BoardsCatalogContentProps) {
  const { t } = useTranslation(['ui', 'errors'])

  if (content.isNotFound) {
    return (
      <p role="alert" className="text-muted-foreground px-4 my-auto text-center">
        {t('errors:NOT_FOUND')}
      </p>
    )
  }
  if (content.isPending) return <BoardsCatalogLoading label={t('boards.loading')} />
  if (!content.hasData) {
    return (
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
            loading={content.isFetching}
            onClick={content.retryInitialLoad}
          >
            {t('boards.retry')}
          </Button>
        </CatalogMessage>
      </div>
    )
  }
  if (content.isEmpty) {
    return canCreate ? (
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
  }

  return (
    <BoardsCatalogList
      boards={content.boards}
      userId={userId}
      workspaceId={workspaceId}
      isFetching={content.isFetching}
      {...content.pagination}
    />
  )
}
