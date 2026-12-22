import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cameraController, useCanvasStore } from '@/entities/canvas'
import { createElementsStore, ElementsContext } from '@/entities/element'
import { currentUserQueryKey } from '@/entities/user'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { i18n } from '@/shared/lib/i18n'
import { Board } from './board'

let store: ReturnType<typeof createElementsStore>
let queryClient: QueryClient
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ElementsContext value={store}>{children}</ElementsContext>
    </QueryClientProvider>
  )
}

vi.mock('react-konva', async () => {
  const { forwardRef } = await import('react')

  interface StageClickEvent {
    evt: { button: number }
    currentTarget: { getStage: () => { getPointerPosition: () => { x: number; y: number } } }
  }

  return {
    Stage: ({
      children,
      onClick,
    }: {
      children?: React.ReactNode
      onClick?: (event: StageClickEvent) => void
    }) => (
      <div
        data-testid="stage"
        onClick={(domEvent) => {
          const [x, y] = (domEvent.currentTarget.getAttribute('data-pointer') ?? '0,0')
            .split(',')
            .map(Number)

          onClick?.({
            evt: { button: domEvent.button },
            currentTarget: { getStage: () => ({ getPointerPosition: () => ({ x, y }) }) },
          })
        }}
      >
        {children}
      </div>
    ),
    Layer: forwardRef<HTMLDivElement, { children?: React.ReactNode }>(({ children }, ref) => (
      <div ref={ref} data-testid="layer">
        {children}
      </div>
    )),
    Shape: () => null,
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

describe('Board', () => {
  beforeEach(() => {
    cameraController.cancel()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 1 },
      target: { x: 0, y: 0, scale: 1 },
      gridVisible: true,
    })
    store = createElementsStore()
    queryClient = new QueryClient()
    queryClient.setQueryData(currentUserQueryKey, mockAuthResponse.user)
  })

  test('показывает инструменты, палитру и масштаб', () => {
    render(<Board />, { wrapper })

    expect(screen.getByRole('toolbar', { name: 'Инструменты доски' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Масштаб доски' })).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  test('переключается с курсора на стикер и сохраняет недоступность текста', async () => {
    const user = userEvent.setup()
    render(<Board />, { wrapper })

    expect(screen.getByRole('button', { name: 'Выбор' })).toHaveAttribute('aria-pressed', 'true')
    const sticky = screen.getByRole('button', { name: 'Стикер' })
    await user.click(sticky)
    expect(sticky).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Текст' })).toBeDisabled()
  })

  test('увеличивает масштаб кнопкой', async () => {
    const user = userEvent.setup()
    render(<Board />, { wrapper })

    await user.click(screen.getByRole('button', { name: 'Увеличить масштаб' }))

    expect(screen.getByText('125%')).toBeInTheDocument()
  })

  test('уменьшает масштаб кнопкой', async () => {
    const user = userEvent.setup()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 2 },
      target: { x: 0, y: 0, scale: 2 },
    })
    render(<Board />, { wrapper })

    await user.click(screen.getByRole('button', { name: 'Уменьшить масштаб' }))

    expect(screen.getByText('175%')).toBeInTheDocument()
  })

  test('сбрасывает масштаб кнопкой', async () => {
    const user = userEvent.setup()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 2 },
      target: { x: 0, y: 0, scale: 2 },
    })
    render(<Board />, { wrapper })

    await user.click(screen.getByRole('button', { name: 'Сбросить масштаб' }))

    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  test('на нижней границе масштаба доступно только увеличение', async () => {
    const user = userEvent.setup()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 0.1 },
      target: { x: 0, y: 0, scale: 0.1 },
    })
    render(<Board />, { wrapper })

    expect(screen.getByRole('button', { name: 'Уменьшить масштаб' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Увеличить масштаб' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Увеличить масштаб' }))

    expect(screen.getByText('35%')).toBeInTheDocument()
  })

  test('на верхней границе масштаба доступно только уменьшение', async () => {
    const user = userEvent.setup()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 5 },
      target: { x: 0, y: 0, scale: 5 },
    })
    render(<Board />, { wrapper })

    expect(screen.getByRole('button', { name: 'Увеличить масштаб' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Уменьшить масштаб' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Уменьшить масштаб' }))

    expect(screen.getByText('475%')).toBeInTheDocument()
  })

  test('открывает доску с курсором и не создаёт фигуру по клику или клавише R', async () => {
    const user = userEvent.setup()
    render(<Board />, { wrapper })

    expect(screen.getByRole('button', { name: 'Выбор' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Фигура' })).toBeDisabled()

    await user.keyboard('r')
    await user.click(screen.getByTestId('stage'))
    expect(store.getState().elements).toHaveLength(0)
  })
})
