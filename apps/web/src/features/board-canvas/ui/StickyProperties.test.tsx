import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { ElementEnum } from '@fanera/contracts'
import { createStickyElement, createElementsStore, ElementsContext } from '@/entities/element'
import { i18n } from '@/shared/lib/i18n'
import { StickyProperties } from './StickyProperties'

let store: ReturnType<typeof createElementsStore>
function wrapper({ children }: { children: React.ReactNode }) {
  return <ElementsContext value={store}>{children}</ElementsContext>
}

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

beforeEach(() => {
  store = createElementsStore()
})

describe('StickyProperties', () => {
  test('changes typography, alignment and layer with UI-kit buttons', async () => {
    const user = userEvent.setup()
    const first = createStickyElement({
      x: 0,
      y: 0,
      w: 300,
      h: 300,
      z: '1',
      createdBy: '11111111-1111-4111-8111-111111111111',
    })
    const second = createStickyElement({ ...first, z: '2' })
    store.getState().addElements([first, second])

    const { rerender } = render(
      <StickyProperties sticky={first} layerIndex={0} lastLayerIndex={1} />,
      { wrapper },
    )

    expect(screen.getByRole('button', { name: 'Назад' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'L' }))
    await user.click(
      within(screen.getByRole('group', { name: 'Выравнивание по горизонтали' })).getByRole(
        'button',
        { name: 'Слева' },
      ),
    )
    await user.click(
      within(screen.getByRole('group', { name: 'Выравнивание по вертикали' })).getByRole('button', {
        name: 'Сверху',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Вперёд' }))

    const updated = store.getState().elements.find((element) => element.id === first.id)
    expect(updated).toMatchObject({
      style: { fontSize: 20, textAlign: 'left' },
      verticalAlign: 'top',
      z: '2',
    })
    if (!updated || updated.type !== ElementEnum.STICKY) throw new Error('Sticky was not updated')

    rerender(<StickyProperties sticky={updated} layerIndex={1} lastLayerIndex={1} />)
    expect(screen.getByRole('button', { name: 'L' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Вперёд' })).toBeDisabled()
  })
})
