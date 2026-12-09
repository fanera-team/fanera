import { useTranslation } from 'react-i18next'

export function NotFoundPage() {
  const { t } = useTranslation('ui')

  return (
    <main className="grid min-h-dvh place-items-center">
      <h1>{t('notFound.title')}</h1>
    </main>
  )
}
