import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { useCanvasStore } from '@/entities/canvas'
import { ElementEnum, ShapeEnum, useElementsStore } from '@/entities/element'
import type { StickyColor } from '@/shared/components/ui'
import { STICKY_COLOR_PALETTE } from '@/entities/element'
import { useCreateShape } from './useCreateShape'

describe('useCreateShape', () => {
  beforeEach(() => {
    useElementsStore.setState({ elements: [] })
    useCanvasStore.setState({
      camera: { x: 0, y: 0, scale: 1 },
      target: { x: 0, y: 0, scale: 1 },
    })
  })

  test('creates rectangle shape on canvas click', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }))

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    const elements = useElementsStore.getState().elements
    expect(elements).toHaveLength(1)
    expect(elements[0].type).toBe(ElementEnum.SHAPE)
    expect(elements[0]).toMatchObject({ shape: ShapeEnum.RECTANGLE })
  })

  test('creates two rectangle shapes on canvas click', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }))

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
      result.current.handleCanvasClick?.({ x: 400, y: 400 })
    })

    expect(useElementsStore.getState().elements).toHaveLength(2)
  })

  test('creates elements with increasing order keys', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }))

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })
    act(() => {
      result.current.handleCanvasClick?.({ x: 400, y: 400 })
    })

    const [first, second] = useElementsStore.getState().elements
    expect(second.z > first.z).toBe(true)
  })

  test('creates element with selected color', () => {
    const { result, rerender } = renderHook(
      ({ color }: { color: StickyColor }) => useCreateShape({ activeTool: 'shape', color }),
      { initialProps: { color: 'yellow' } },
    )

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    rerender({ color: 'pink' })
    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    const elements = useElementsStore.getState().elements
    expect(elements).toHaveLength(2)
    expect(elements[0]).toMatchObject({ style: { fill: STICKY_COLOR_PALETTE.yellow } })
    expect(elements[1]).toMatchObject({ style: { fill: STICKY_COLOR_PALETTE.pink } })
  })

  test('creates element in world coordinates', () => {
    useCanvasStore.getState().setCamera({ x: 100, y: 50, scale: 2 })
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }))

    act(() => {
      result.current.handleCanvasClick?.({ x: 340, y: 270 })
    })

    const [element] = useElementsStore.getState().elements
    expect(element.x).toBe(120)
    expect(element.y).toBe(110)
  })

  test('creates element by the actual camera while its write is pending', () => {
    useCanvasStore.getState().setTarget({ x: 100, y: 50, scale: 2 })
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }))

    act(() => {
      result.current.handleCanvasClick?.({ x: 340, y: 270 })
    })

    const [element] = useElementsStore.getState().elements
    expect(element.x).toBe(120)
    expect(element.y).toBe(110)
  })

  test('creates element above an element with a key outside the digit alphabet', () => {
    const { result } = renderHook(() => useCreateShape({ activeTool: 'shape', color: 'yellow' }))

    act(() => {
      result.current.handleCanvasClick?.({ x: 300, y: 300 })
    })

    const [element] = useElementsStore.getState().elements
    useElementsStore.setState({ elements: [{ ...element, z: '_' }] })

    act(() => {
      result.current.handleCanvasClick?.({ x: 400, y: 400 })
    })

    const [, second] = useElementsStore.getState().elements
    expect(second.z > '_').toBe(true)
  })

  test.each(['select', 'sticky', 'text', 'arrow'] as const)(
    'does not create element for %s tool',
    (activeTool) => {
      const { result } = renderHook(() => useCreateShape({ activeTool, color: 'yellow' }))

      expect(result.current.handleCanvasClick).toBeNull()

      act(() => {
        result.current.handleCanvasClick?.({ x: 300, y: 300 })
      })

      expect(useElementsStore.getState().elements).toHaveLength(0)
    },
  )
})
