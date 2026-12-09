import { useTranslation } from 'react-i18next'

export function BoardsPage() {
  const { t } = useTranslation('ui')
  return <h1>{t('boards.title')}</h1>
}
