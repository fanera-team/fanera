import { createElement } from 'react'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { useCanvasStore } from '@/entities/canvas'
import {
  BoardDocumentContext,
  ElementEnum,
  ShapeEnum,
  SHAPE_COLOR_PALETTE,
  addBoardElement,
  createBoardDocument,
  createElementsStore,
  createStickyElement,
  ElementsContext,
  getBoardElements,
} from '@/entities/element'
import type { StickyColor } from '@/shared/components/ui'
import { useCreateShape } from './useCreateShape'

let store: ReturnType<typeof createElementsStore>
function wrapper({ children }: { children: React.ReactNode }) {
  return createElement(ElementsContext.Provider, { value: store }, children)
}

describe('useCreateShape', () => {
  beforeEach(() => {
    store = createElementsStore()
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 1 },
      target: { x: 0, y: 0, scale: 1 },
    })
  })

  test('creates rectangle shape on canvas click', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }), {
      wrapper,
    })

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    const elements = store.getState().elements
    expect(elements).toHaveLength(1)
    expect(elements[0].type).toBe(ElementEnum.SHAPE)
    expect(elements[0]).toMatchObject({ shape: ShapeEnum.RECTANGLE })
  })

  test('creates two rectangle shapes on canvas click', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }), {
      wrapper,
    })

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
      result.current.handleCanvasClick?.({ x: 400, y: 400 })
    })

    expect(store.getState().elements).toHaveLength(2)
  })

  test('writes new shapes only to the document when both contexts are provided', () => {
    const document = createBoardDocument('board-id')
    const existing = createStickyElement({
      x: 0,
      y: 0,
      w: 120,
      h: 120,
      z: '1',
      createdBy: 'user-1',
    })
    addBoardElement(document, existing)

    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }), {
      wrapper: ({ children }) =>
        createElement(
          ElementsContext.Provider,
          { value: store },
          createElement(BoardDocumentContext, { value: document }, children),
        ),
    })

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
      result.current.handleCanvasClick?.({ x: 400, y: 400 })
    })

    expect(store.getState().elements).toEqual([])

    const elements = getBoardElements(document)
    expect(elements).toHaveLength(3)

    const created = elements.filter((element) => element.id !== existing.id)
    expect(created).toHaveLength(2)
    expect(created).toMatchObject([{ type: ElementEnum.SHAPE }, { type: ElementEnum.SHAPE }])
    expect(created[0].z > existing.z).toBe(true)
    expect(created[1].z > created[0].z).toBe(true)
  })

  test('creates elements with increasing order keys', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }), {
      wrapper,
    })

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })
    act(() => {
      result.current.handleCanvasClick?.({ x: 400, y: 400 })
    })

    const [first, second] = store.getState().elements
    expect(second.z > first.z).toBe(true)
  })

  test('creates element with selected color', () => {
    const { result, rerender } = renderHook(
      ({ color }: { color: StickyColor }) => useCreateShape({ activeTool: 'shape', color }),
      { wrapper, initialProps: { color: 'yellow' } },
    )

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    rerender({ color: 'pink' })
    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    const elements = store.getState().elements
    expect(elements).toHaveLength(2)
    expect(elements[0]).toMatchObject({ style: { fill: SHAPE_COLOR_PALETTE.yellow } })
    expect(elements[1]).toMatchObject({ style: { fill: SHAPE_COLOR_PALETTE.pink } })
  })

  test('creates element in world coordinates', () => {
    useCanvasStore.getState().setCamera({ x: 100, y: 50, scale: 2 })
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }), {
      wrapper,
    })

    act(() => {
      result.current.handleCanvasClick?.({ x: 340, y: 270 })
    })

    const [element] = store.getState().elements
    expect(element.x).toBe(120)
    expect(element.y).toBe(110)
  })

  test('creates element by the actual camera while its write is pending', () => {
    useCanvasStore.getState().setTarget({ x: 100, y: 50, scale: 2 })
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }), {
      wrapper,
    })

    act(() => {
      result.current.handleCanvasClick?.({ x: 340, y: 270 })
    })

    const [element] = store.getState().elements
    expect(element.x).toBe(120)
    expect(element.y).toBe(110)
  })

  test('creates element above an element with a key outside the digit alphabet', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }), {
      wrapper,
    })

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    const [element] = store.getState().elements
    store.setState({ elements: [{ ...element, z: '_' }] })

    act(() => {
      result.current.handleCanvasClick?.({ x: 400, y: 400 })
    })

    const [, second] = store.getState().elements
    expect(second.z > '_').toBe(true)
  })

  test.each(['select', 'sticky', 'text', 'arrow'] as const)(
    'does not create element for %s tool',
    (activeTool) => {
      const { result } = renderHook(() => useCreateShape({ activeTool, color: 'yellow' }), {
        wrapper,
      })

      expect(result.current.handleCanvasClick).toBeNull()

      act(() => {
        result.current.handleCanvasClick?.({ x: 300, y: 300 })
      })

      expect(store.getState().elements).toHaveLength(0)
    },
  )
})
