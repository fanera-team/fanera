import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { BoardElements } from '@/entities/element'
import { Board } from '@/widgets/board'

export function BoardPage() {
  const { boardId } = useParams<'boardId'>()
  const { t } = useTranslation('ui')

  if (!boardId) return null
  return (
    <BoardElements key={boardId} boardId={boardId}>
      <h1 className="sr-only">{t('board.title')}</h1>

      <Board className="inset-0 absolute isolate" />
    </BoardElements>
  )
}
