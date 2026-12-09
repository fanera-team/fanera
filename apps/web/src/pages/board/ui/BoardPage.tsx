import { useTranslation } from 'react-i18next'

export function BoardPage() {
  const { t } = useTranslation('ui')

  return (
    <main className="grid min-h-dvh place-items-center">
      <h1>{t('board.title')}</h1>
    </main>
  )
}
