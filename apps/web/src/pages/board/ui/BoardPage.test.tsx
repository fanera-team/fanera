import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { useElementsStore } from '@/entities/element'
import { i18n } from '@/shared/lib/i18n'
import { BoardPage } from './BoardPage'

vi.mock('react-konva', async () => {
  const { forwardRef } = await import('react')

  return {
    Stage: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="stage">{children}</div>
    ),
    Layer: forwardRef<HTMLDivElement, { children?: React.ReactNode }>(({ children }, ref) => (
      <div ref={ref} data-testid="layer">
        {children}
      </div>
    )),
    Rect: () => <div data-testid="rect" />,
    Ellipse: () => <div data-testid="ellipse" />,
  }
})

vi.mock('@/shared/lib/hooks', () => ({
  useResizeObserver: () => ({ width: 800, height: 600 }),
}))

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

describe('BoardPage', () => {
  beforeEach(() => {
    useElementsStore.setState({ elements: [] })
  })

  test('создаёт 5000 элементов на пустой доске', async () => {
    const user = userEvent.setup()
    render(<BoardPage />)

    await user.click(screen.getByRole('button', { name: 'Создать 5000 элементов' }))

    const elements = useElementsStore.getState().elements
    expect(elements).toHaveLength(5000)
  })

  test('добавляет элементы к непустой доске, не теряя прежних', async () => {
    const user = userEvent.setup()
    render(<BoardPage />)

    await user.click(screen.getByRole('button', { name: 'Создать 5000 элементов' }))

    const before = useElementsStore.getState().elements
    const maxZ = before[before.length - 1].z

    await user.click(screen.getByRole('button', { name: 'Создать 5000 элементов' }))

    const elements = useElementsStore.getState().elements
    expect(elements).toHaveLength(10000)
    expect(elements.slice(0, 5000)).toEqual(before)
    expect(elements[5000].z > maxZ).toBe(true)
  })
})
