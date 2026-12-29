import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ElementEnum, ShapeEnum, type ShapeElement } from '@fanera/contracts'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { ReactNode } from 'react'
import { useCanvasStore } from '@/entities/canvas'
import {
  BoardDocumentContext,
  addBoardElement,
  createBoardDocument,
  createElementsStore,
  createStickyElement,
  ElementsContext,
} from '@/entities/element'
import { BoardCanvas } from './BoardCanvas'

let store: ReturnType<typeof createElementsStore>
function wrapper({ children }: { children: React.ReactNode }) {
  return <ElementsContext value={store}>{children}</ElementsContext>
}

interface StageProps {
  width?: number
  height?: number
  className?: string
  children?: ReactNode
  onClick?: (event: KonvaEventObject<MouseEvent>) => void
  onPointerDblClick?: (event: KonvaEventObject<PointerEvent>) => void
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
      ({ width, height, className, children, onClick, onPointerDblClick }: StageProps, ref) => {
        const content = useRef<HTMLDivElement>(null)
        useImperativeHandle(ref, () => ({ getContent: () => content.current }))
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
            onDoubleClick={(domEvent) => {
              const stickyId = domEvent.currentTarget.getAttribute('data-sticky-id')
              onPointerDblClick?.({
                evt: { button: domEvent.button, target: domEvent.target },
                target: stickyId ? { findAncestor: () => ({ id: () => stickyId }) } : undefined,
              } as unknown as KonvaEventObject<PointerEvent>)
            }}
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

  test('opens the editor on double click for a sticker from the board document', () => {
    const boardDocument = createBoardDocument('board-id')
    const sticky = createStickyElement({
      x: 10,
      y: 20,
      w: 100,
      h: 50,
      z: '1',
      createdBy: element.createdBy,
    })
    addBoardElement(boardDocument, sticky)
    expect(store.getState().elements).toHaveLength(0)

    render(<BoardCanvas width={800} height={600} onClick={null} />, {
      wrapper: ({ children }) => (
        <BoardDocumentContext value={boardDocument}>
          <ElementsContext value={store}>{children}</ElementsContext>
        </BoardDocumentContext>
      ),
    })

    const stage = screen.getByTestId('stage')
    stage.setAttribute('data-sticky-id', sticky.id)
    fireEvent.doubleClick(stage)

    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(store.getState().elements).toHaveLength(0)
  })

  test('asks before deleting the selected element and leaves it unchanged on cancel', async () => {
    const user = userEvent.setup()
    const sticky = {
      ...createStickyElement({
        x: 10,
        y: 20,
        w: 100,
        h: 50,
        z: '1',
        createdBy: element.createdBy,
      }),
      text: 'Keep me',
    }
    store.getState().addElement(sticky)
    render(<BoardCanvas width={800} height={600} onClick={null} />, { wrapper })

    await user.click(screen.getByRole('button', { name: /Keep me/ }))
    await user.keyboard('{Enter}')
    fireEvent.keyDown(window, { key: 'Delete' })

    expect(store.getState().elements).toContainEqual(sticky)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(store.getState().elements).toContainEqual(sticky)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('deletes the selected element only after confirmation', async () => {
    const user = userEvent.setup()
    const sticky = {
      ...createStickyElement({
        x: 10,
        y: 20,
        w: 100,
        h: 50,
        z: '1',
        createdBy: element.createdBy,
      }),
      text: 'Delete me',
    }
    store.getState().addElement(sticky)
    render(<BoardCanvas width={800} height={600} onClick={null} />, { wrapper })

    await user.click(screen.getByRole('button', { name: /Delete me/ }))
    await user.keyboard('{Enter}')
    fireEvent.keyDown(window, { key: 'Backspace' })

    expect(store.getState().elements).toContainEqual(sticky)
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(store.getState().elements).not.toContainEqual(sticky)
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
