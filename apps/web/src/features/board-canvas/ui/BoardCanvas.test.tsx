import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ElementEnum, ShapeEnum, type ShapeElement } from '@fanera/contracts'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useCanvasStore } from '@/entities/canvas'
import { createStickyElement, createElementsStore, ElementsContext } from '@/entities/element'
import { currentUserQueryKey } from '@/entities/user'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { BoardCanvas } from './BoardCanvas'

let store: ReturnType<typeof createElementsStore>
let queryClient: QueryClient
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ElementsContext value={store}>{children}</ElementsContext>
    </QueryClientProvider>
  )
}

function placeSticky(stage: HTMLElement, pointer = '120,240') {
  stage.setAttribute('data-pointer', pointer)
  fireEvent.pointerDown(stage, { button: 0, pointerId: 1, isPrimary: true })
  fireEvent.pointerUp(stage, { button: 0, pointerId: 1, isPrimary: true })
}

interface StageProps {
  width?: number
  height?: number
  className?: string
  children?: ReactNode
  onClick?: (event: KonvaEventObject<MouseEvent>) => void
  onPointerDown?: (event: KonvaEventObject<PointerEvent>) => void
  onPointerUp?: (event: KonvaEventObject<PointerEvent>) => void
}

interface LayerProps {
  x?: number
  y?: number
  scaleX?: number
  scaleY?: number
  children?: ReactNode
}

vi.mock('react-konva', async () => {
  const { forwardRef, useImperativeHandle, useRef } = await import('react')

  return {
    Stage: forwardRef(
      (
        { width, height, className, children, onClick, onPointerDown, onPointerUp }: StageProps,
        ref,
      ) => {
        const content = useRef<HTMLDivElement>(null)
        useImperativeHandle(ref, () => ({ getContent: () => content.current }))

        function toPointerEvent(domEvent: ReactPointerEvent<HTMLDivElement>) {
          const [x, y] = (domEvent.currentTarget.getAttribute('data-pointer') ?? '0,0')
            .split(',')
            .map(Number)
          const stage = {
            getPointerPosition: () => ({ x, y }),
            width: () => width ?? 0,
            height: () => height ?? 0,
          }
          const node = {
            getStage: () => stage,
            findAncestor: () => null,
          }

          return {
            evt: domEvent.nativeEvent,
            target: node,
            currentTarget: node,
          } as unknown as KonvaEventObject<PointerEvent>
        }

        return (
          <div
            ref={content}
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
            onPointerDown={(domEvent) => onPointerDown?.(toPointerEvent(domEvent))}
            onPointerUp={(domEvent) => onPointerUp?.(toPointerEvent(domEvent))}
          >
            {children}
          </div>
        )
      },
    ),
    Layer: forwardRef(({ x = 0, y = 0, scaleX = 1, scaleY = 1, children }: LayerProps, ref) => {
      useImperativeHandle(ref, () => ({ position: () => ({ x, y }), scaleX: () => scaleX }))
      return (
        <div
          data-testid="layer"
          data-x={String(x)}
          data-y={String(y)}
          data-scale-x={String(scaleX)}
          data-scale-y={String(scaleY)}
        >
          {children}
        </div>
      )
    }),
    Group: ({ children }: { children?: ReactNode }) => <>{children}</>,
    Text: () => null,
    Shape: () => null,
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
    Ellipse: ({ x, y, radiusX, radiusY, fill, stroke }: Record<string, unknown>) => (
      <div
        data-testid="ellipse"
        data-x={String(x)}
        data-y={String(y)}
        data-radius-x={String(radiusX)}
        data-radius-y={String(radiusY)}
        data-fill={String(fill)}
        data-stroke={String(stroke)}
      />
    ),
  }
})

const element: ShapeElement = {
  id: '11111111-1111-4111-8111-111111111111',
  type: ElementEnum.SHAPE,
  shape: ShapeEnum.RECTANGLE,
  x: 10,
  y: 20,
  w: 100,
  h: 50,
  rotation: 0,
  z: '1',
  createdBy: '11111111-1111-4111-8111-111111111111',
  updatedAt: 0,
  style: { fill: '#ffe99e' },
}

const upperElement: ShapeElement = {
  ...element,
  id: '22222222-2222-4222-8222-222222222222',
  z: '2',
  style: { fill: '#f8dde3' },
}

describe('BoardCanvas', () => {
  beforeEach(() => {
    useCanvasStore.setState({ camera: { x: 0, y: 0, scale: 1 } })
    store = createElementsStore()
    queryClient = new QueryClient()
    queryClient.setQueryData(currentUserQueryKey, mockAuthResponse.user)
  })

  test('does not render the stage without a size', () => {
    const { container, rerender } = render(<BoardCanvas width={0} height={0} onClick={null} />, {
      wrapper,
    })
    expect(container).toBeEmptyDOMElement()

    rerender(<BoardCanvas width={undefined} height={undefined} onClick={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  test('renders the stage and the layer with the given size', () => {
    render(<BoardCanvas width={800} height={600} onClick={null} />, { wrapper })

    const stage = screen.getByTestId('stage')
    expect(stage).toHaveAttribute('data-width', '800')
    expect(stage).toHaveAttribute('data-height', '600')
    expect(stage).not.toHaveClass('cursor-default')
    expect(screen.getByTestId('layer')).toBeInTheDocument()
  })

  test('renders the elements of the board', () => {
    store.setState({ elements: [element] })
    render(<BoardCanvas width={800} height={600} onClick={null} />, { wrapper })

    const rect = screen.getByTestId('rect')
    expect(rect).toHaveAttribute('data-x', '10')
    expect(rect).toHaveAttribute('data-y', '20')
    expect(rect).toHaveAttribute('data-fill', '#ffe99e')
  })

  test('renders the elements in the order of their z keys', () => {
    store.setState({ elements: [upperElement, element] })
    render(<BoardCanvas width={800} height={600} onClick={null} />, { wrapper })

    const rects = screen.getAllByTestId('rect')
    expect(rects).toHaveLength(2)
    expect(rects[0]).toHaveAttribute('data-fill', '#ffe99e')
    expect(rects[1]).toHaveAttribute('data-fill', '#f8dde3')
  })

  test('reports the pointer position on a left mouse button click', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<BoardCanvas width={800} height={600} onClick={onClick} />, { wrapper })

    const stage = screen.getByTestId('stage')
    stage.setAttribute('data-pointer', '120,240')
    await user.click(stage)

    expect(onClick).toHaveBeenCalledWith({ x: 120, y: 240 })
  })

  test('ignores clicks of the other mouse buttons', () => {
    const onClick = vi.fn()
    render(<BoardCanvas width={800} height={600} onClick={onClick} />, { wrapper })

    fireEvent.click(screen.getByTestId('stage'), { button: 2 })

    expect(onClick).not.toHaveBeenCalled()
  })

  test('does not fail when the click handler is not given', async () => {
    const user = userEvent.setup()
    render(<BoardCanvas width={800} height={600} onClick={null} />, { wrapper })

    await user.click(screen.getByTestId('stage'))
  })

  test('creates a sticky with the current user as author', () => {
    render(<BoardCanvas width={800} height={600} activeTool="sticky" onClick={null} />, { wrapper })

    placeSticky(screen.getByTestId('stage'))

    const elements = store.getState().elements
    expect(elements).toHaveLength(1)
    expect(elements[0]).toMatchObject({
      type: ElementEnum.STICKY,
      createdBy: mockAuthResponse.user.id,
    })
  })

  test('does not create a sticky without a current user', () => {
    queryClient.setQueryData(currentUserQueryKey, null)
    render(<BoardCanvas width={800} height={600} activeTool="sticky" onClick={null} />, { wrapper })

    placeSticky(screen.getByTestId('stage'))

    expect(store.getState().elements).toHaveLength(0)
  })

  test('saves a draft once when an outside pointerdown is followed by blur', async () => {
    const user = userEvent.setup()
    const sticky = createStickyElement({
      x: 400,
      y: 200,
      w: 300,
      h: 300,
      z: '1',
      createdBy: element.createdBy,
    })
    store.getState().addElement(sticky)
    render(<BoardCanvas width={800} height={600} activeTool="sticky" onClick={null} />, { wrapper })

    await user.tab()
    await user.keyboard('{Enter}')
    const editor = screen.getByRole('textbox')
    expect(editor).toHaveFocus()
    await user.type(editor, 'Draft')

    const writes = vi.fn()
    const unsubscribe = store.subscribe(writes)
    try {
      // Capture and blur can run before React removes the textarea.
      act(() => {
        fireEvent.pointerDown(screen.getByTestId('stage'), { button: 0 })
        fireEvent.blur(editor)
      })
      expect(writes).toHaveBeenCalledTimes(1)
      expect(store.getState().elements).toMatchObject([{ id: sticky.id, text: 'Draft' }])
    } finally {
      unsubscribe()
    }
  })
})
