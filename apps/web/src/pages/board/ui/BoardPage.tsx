import { useTranslation } from 'react-i18next'
import { createShapeBatch, getMaxZ, useElementsStore } from '@/entities/element'
import { ANONYMOUS_USER_ID } from '@/shared/api'
import { Button } from '@/shared/components/ui'
import { Board } from '@/widgets/board'

const STRESS_ELEMENTS_COUNT = 5000

export function BoardPage() {
  const { t } = useTranslation('ui')
  const addElements = useElementsStore((state) => state.addElements)

  function createStressElements() {
    const startZ = getMaxZ(useElementsStore.getState().elements)
    addElements(
      createShapeBatch({ count: STRESS_ELEMENTS_COUNT, createdBy: ANONYMOUS_USER_ID, startZ }),
    )
  }

  return (
    <main className="bg-canvas relative h-dvh w-full">
      <h1 className="sr-only">{t('board.title')}</h1>

      <Board className="inset-0 absolute" />

      <div className="inset-x-0 top-20 p-4 pointer-events-none absolute flex justify-center">
        <Button
          variant="secondary"
          size="s"
          className="pointer-events-auto"
          onClick={createStressElements}
        >
          {t('board.create5000')}
        </Button>
      </div>
    </main>
  )
}
