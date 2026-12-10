import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { boardPath } from '@/shared/config/routes'
import { Button } from '@/shared/components/ui'

// Каталога досок ещё нет, поэтому кнопка ведёт на демо-доску. Когда появится список,
// здесь будет id выбранной доски.
const DEMO_BOARD_ID = 'demo'

export function BoardsPage() {
  const { t } = useTranslation('ui')
  const navigate = useNavigate()

  return (
    <div className="gap-4 p-4 md:p-6 flex flex-col">
      <h1 className="text-foreground text-2xl font-semibold">{t('boards.title')}</h1>
      <Button
        variant="secondary"
        className="w-fit"
        onClick={() => navigate(boardPath(DEMO_BOARD_ID))}
      >
        {t('boards.openBoard')}
      </Button>
    </div>
  )
}
