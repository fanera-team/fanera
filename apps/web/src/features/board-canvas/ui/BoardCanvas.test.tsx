import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { ReactNode } from 'react'
import { useCanvasStore } from '@/entities/canvas'
import {
  ELEMENT_TYPE,
  SHAPE_TYPE,
  useElementsStore,
  type RectangleElement,
} from '@/entities/element'
import { BoardCanvas } from './BoardCanvas'

interface StageProps {
  width?: number
  height?: number
  className?: string
  children?: ReactNode
  onClick?: (event: KonvaEventObject<MouseEvent>) => void
}

interface LayerProps {
  x?: number
  y?: number
  scaleX?: number
  scaleY?: number
  children?: ReactNode
}

vi.mock('react-konva', async () => {
  const { forwardRef } = await import('react')

  return {
    Stage: ({ width, height, className, children, onClick }: StageProps) => (
      <div
        data-testid="stage"
        data-width={String(width)}
        data-height={String(height)}
        className={className}
        onClick={(domEvent) => {
          const [x, y] = (domEvent.currentTarget.getAttribute('data-pointer') ?? '0,0')
            .split(',')
            .map(Number)

          onClick?.({
            evt: { button: domEvent.button },
            currentTarget: { getStage: () => ({ getPointerPosition: () => ({ x, y }) }) },
          } as unknown as KonvaEventObject<MouseEvent>)
        }}
      >
        {children}
      </div>
    ),
    Layer: forwardRef<HTMLDivElement, LayerProps>(({ x, y, scaleX, scaleY, children }, ref) => (
      <div
        ref={ref}
        data-testid="layer"
        data-x={String(x)}
        data-y={String(y)}
        data-scale-x={String(scaleX)}
        data-scale-y={String(scaleY)}
      >
        {children}
      </div>
    )),
    Rect: ({ x, y, width, height, fill, stroke }: Record<string, unknown>) => (
      <div
        data-testid="rect"
        data-x={String(x)}
        data-y={String(y)}
        data-width={String(width)}
        data-height={String(height)}
        data-fill={String(fill)}
        data-stroke={String(stroke)}
      />
    ),
    Circle: ({ x, y, radius, fill, stroke }: Record<string, unknown>) => (
      <div
        data-testid="circle"
        data-x={String(x)}
        data-y={String(y)}
        data-radius={String(radius)}
        data-fill={String(fill)}
        data-stroke={String(stroke)}
      />
    ),
  }
})

const element: RectangleElement = {
  id: 'element-1',
  type: ELEMENT_TYPE.SHAPE,
  shapeType: SHAPE_TYPE.RECTANGLE,
  x: 10,
  y: 20,
  width: 100,
  height: 50,
  fill: '#ffe99e',
}

describe('BoardCanvas', () => {
  beforeEach(() => {
    useCanvasStore.setState({ camera: { x: 0, y: 0, scale: 1 } })
    useElementsStore.setState({ elements: [] })
  })

  test('does not render the stage without a size', () => {
    const { container, rerender } = render(<BoardCanvas width={0} height={0} onClick={null} />)
    expect(container).toBeEmptyDOMElement()

    rerender(<BoardCanvas width={undefined} height={undefined} onClick={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  test('renders the stage and the layer with the given size', () => {
    render(<BoardCanvas width={800} height={600} onClick={null} />)

    const stage = screen.getByTestId('stage')
    expect(stage).toHaveAttribute('data-width', '800')
    expect(stage).toHaveAttribute('data-height', '600')
    expect(stage).toHaveClass('cursor-default')
    expect(screen.getByTestId('layer')).toBeInTheDocument()
  })

  test('renders the elements of the board', () => {
    useElementsStore.setState({ elements: [element] })
    render(<BoardCanvas width={800} height={600} onClick={null} />)

    const rect = screen.getByTestId('rect')
    expect(rect).toHaveAttribute('data-x', '10')
    expect(rect).toHaveAttribute('data-y', '20')
    expect(rect).toHaveAttribute('data-fill', '#ffe99e')
  })

  test('reports the pointer position on a left mouse button click', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<BoardCanvas width={800} height={600} onClick={onClick} />)

    const stage = screen.getByTestId('stage')
    stage.setAttribute('data-pointer', '120,240')
    await user.click(stage)

    expect(onClick).toHaveBeenCalledWith({ x: 120, y: 240 })
  })

  test('ignores clicks of the other mouse buttons', () => {
    const onClick = vi.fn()
    render(<BoardCanvas width={800} height={600} onClick={onClick} />)

    fireEvent.click(screen.getByTestId('stage'), { button: 2 })

    expect(onClick).not.toHaveBeenCalled()
  })

  test('does not fail when the click handler is not given', async () => {
    const user = userEvent.setup()
    render(<BoardCanvas width={800} height={600} onClick={null} />)

    await user.click(screen.getByTestId('stage'))
  })
})
