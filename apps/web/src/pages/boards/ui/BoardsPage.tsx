import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { routes } from '@/shared/config/routes'
import { Button } from '@/shared/components/ui'

export function BoardsPage() {
  const { t } = useTranslation('ui')
  const navigate = useNavigate()

  return (
    <div className="gap-4 p-4 md:p-6 flex flex-col">
      <h1 className="text-foreground text-2xl font-semibold">{t('auth.boardsPlaceholder')}</h1>
      <Button variant="secondary" className="w-fit" onClick={() => navigate(routes.board)}>
        {t('boards.openBoard')}
      </Button>
    </div>
  )
}
