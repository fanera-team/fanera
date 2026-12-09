import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { cameraController, useCanvasStore } from '@/entities/canvas'
import { useElementsStore } from '@/entities/element'
import { i18n } from '@/shared/lib/i18n'
import { Board } from './board'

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
    })
    useElementsStore.setState({ elements: [] })
  })

  test('показывает инструменты, палитру и масштаб', () => {
    render(<Board />)

    expect(screen.getByRole('toolbar', { name: 'Инструменты доски' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Масштаб доски' })).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  test('выбирает инструмент фигуры и отключает ещё не готовые', () => {
    render(<Board />)

    expect(screen.getByRole('button', { name: 'Фигура' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Стикер' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Текст' })).toBeDisabled()
  })

  test('увеличивает масштаб кнопкой', async () => {
    const user = userEvent.setup()
    render(<Board />)

    await user.click(screen.getByRole('button', { name: 'Увеличить масштаб' }))

    expect(screen.getByText('125%')).toBeInTheDocument()
  })

  test('уменьшает масштаб кнопкой', async () => {
    const user = userEvent.setup()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 2 },
      target: { x: 0, y: 0, scale: 2 },
    })
    render(<Board />)

    await user.click(screen.getByRole('button', { name: 'Уменьшить масштаб' }))

    expect(screen.getByText('175%')).toBeInTheDocument()
  })

  test('сбрасывает масштаб кнопкой', async () => {
    const user = userEvent.setup()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 2 },
      target: { x: 0, y: 0, scale: 2 },
    })
    render(<Board />)

    await user.click(screen.getByRole('button', { name: 'Сбросить масштаб' }))

    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  test('на нижней границе масштаба доступно только увеличение', async () => {
    const user = userEvent.setup()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 0.1 },
      target: { x: 0, y: 0, scale: 0.1 },
    })
    render(<Board />)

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
    render(<Board />)

    expect(screen.getByRole('button', { name: 'Увеличить масштаб' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Уменьшить масштаб' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Уменьшить масштаб' }))

    expect(screen.getByText('475%')).toBeInTheDocument()
  })

  test('создаёт фигуру по клику на холст', async () => {
    const user = userEvent.setup()
    render(<Board />)

    await user.click(screen.getByTestId('stage'))

    const elements = useElementsStore.getState().elements
    expect(elements).toHaveLength(1)
    expect(elements[0].z).toBeTruthy()
  })
})
