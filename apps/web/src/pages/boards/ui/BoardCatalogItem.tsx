import type { BoardSummary } from '@fanera/contracts'
import { useTranslation } from 'react-i18next'
import { RenameBoardMenu } from '@/features/rename-board'
import { BoardRow } from '@/shared/components/ui'

interface BoardCatalogItemProps {
  board: BoardSummary
  userId: string
  workspaceId: string
  updatedLabel: string
  onOpen: () => void
}

export function BoardCatalogItem({
  board,
  userId,
  workspaceId,
  updatedLabel,
  onOpen,
}: BoardCatalogItemProps) {
  const { t } = useTranslation('ui')

  return (
    <li className="bg-card flex items-center">
      <BoardRow
        variant="catalog"
        className="min-w-0 flex-1"
        title={board.title}
        meta={<time dateTime={board.updatedAt}>{updatedLabel}</time>}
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
        onOpen={onOpen}
      />
      {(board.myRole === 'owner' || board.myRole === 'editor') && (
        <RenameBoardMenu key={userId} board={board} userId={userId} workspaceId={workspaceId} />
      )}
    </li>
  )
}
