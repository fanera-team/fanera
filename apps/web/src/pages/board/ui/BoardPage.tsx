import { useTranslation } from 'react-i18next'
import { Board } from '@/widgets/board'

export function BoardPage() {
  const { t } = useTranslation('ui')

  return (
    <>
      <h1 className="sr-only">{t('board.title')}</h1>

      <Board className="inset-0 absolute isolate" />
    </>
  )
}
