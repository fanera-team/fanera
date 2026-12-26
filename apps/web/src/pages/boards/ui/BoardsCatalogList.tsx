import type { BoardSummary } from '@fanera/contracts'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '@/shared/components/ui'
import { boardPath } from '@/shared/config/routes'
import { useFormatBoardUpdate } from '../model/use-format-board-update'
import { BoardCatalogItem } from './BoardCatalogItem'

interface BoardsCatalogListProps {
  boards: BoardSummary[]
  userId: string
  workspaceId: string
  isFetching: boolean
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isFetchNextPageError: boolean
  loadMore: () => void
}

export function BoardsCatalogList({
  boards,
  userId,
  workspaceId,
  isFetching,
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  loadMore,
}: BoardsCatalogListProps) {
  const { t } = useTranslation('ui')
  const navigate = useNavigate()
  const formatBoardUpdate = useFormatBoardUpdate()

  return (
    <>
      <ul className="divide-border divide-y">
        {boards.map((board) => (
          <BoardCatalogItem
            key={board.id}
            board={board}
            userId={userId}
            workspaceId={workspaceId}
            updatedLabel={formatBoardUpdate(board.updatedAt)}
            onOpen={() => void navigate(boardPath(board.id))}
          />
        ))}
      </ul>
      {isFetchNextPageError && (
        <p role="alert" className="text-muted-foreground py-3 text-center">
          {t('boards.loadMoreError')}
        </p>
      )}
      {hasNextPage && (
        <Button
          type="button"
          variant="outline"
          className="my-4 self-center"
          disabled={isFetching}
          loading={isFetchingNextPage}
          onClick={loadMore}
        >
          {t('boards.loadMore')}
        </Button>
      )}
    </>
  )
}
