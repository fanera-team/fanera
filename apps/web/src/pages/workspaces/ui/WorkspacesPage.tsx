import { useTranslation } from 'react-i18next'

export function WorkspacesPage() {
  const { t } = useTranslation('ui')
  return <h1>{t('workspaces.title')}</h1>
}
