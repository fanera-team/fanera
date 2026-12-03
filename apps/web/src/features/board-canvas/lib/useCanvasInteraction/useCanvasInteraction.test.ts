import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { Layer as LayerType } from 'konva/lib/Layer'
import type { Vector2d } from 'konva/lib/types'
import type { RefObject } from 'react'
import { useCanvasStore } from '@/entities/canvas'
import { useCanvasInteraction } from './useCanvasInteraction'

interface EventOptions {
  button?: number
  deltaY?: number
  pointer?: Vector2d | null
}

function createEvent<E extends MouseEvent | WheelEvent>({
  button = 0,
  deltaY = 0,
  pointer = { x: 0, y: 0 },
}: EventOptions = {}): KonvaEventObject<E> {
  return {
    evt: { button, deltaY, preventDefault: vi.fn() },
    currentTarget: {
      getStage: () => ({
        getPointerPosition: () => pointer,
      }),
    },
  } as unknown as KonvaEventObject<E>
}

function createLayerRef(position: Vector2d = { x: 0, y: 0 }) {
  const setPosition = vi.fn()
  const batchDraw = vi.fn()
  const getPosition = vi.fn(() => position)
  const layerRef = {
    current: { setPosition, batchDraw, getPosition },
  } as unknown as RefObject<LayerType | null>

  return { layerRef, setPosition, batchDraw, getPosition }
}

describe('useCanvasInteraction', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useCanvasStore.setState({ camera: { x: 0, y: 0, scale: 1 } })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('starts panning on the middle mouse button only', () => {
    const { layerRef } = createLayerRef()
    const { result } = renderHook(() => useCanvasInteraction({ layerRef }))

    expect(result.current.cursor).toBe('cursor-default')

    act(() => {
      result.current.handlers.onMouseDown?.(createEvent({ button: 0, pointer: { x: 100, y: 100 } }))
    })
    expect(result.current.cursor).toBe('cursor-default')

    act(() => {
      result.current.handlers.onMouseDown?.(createEvent({ button: 1, pointer: { x: 100, y: 100 } }))
    })
    expect(result.current.cursor).toBe('cursor-grabbing')
  })

  test('does not move the camera while the pointer is not pressed', () => {
    const { layerRef, setPosition } = createLayerRef()
    const { result } = renderHook(() => useCanvasInteraction({ layerRef }))

    act(() => {
      result.current.handlers.onMouseMove?.(createEvent({ pointer: { x: 200, y: 200 } }))
    })

    expect(setPosition).not.toHaveBeenCalled()
    expect(useCanvasStore.getState().camera).toEqual({ x: 0, y: 0, scale: 1 })
  })

  test('moves the camera while dragging and commits it on mouse up', () => {
    const { layerRef, setPosition } = createLayerRef({ x: 40, y: 20 })
    const { result } = renderHook(() => useCanvasInteraction({ layerRef }))

    act(() => {
      result.current.handlers.onMouseDown?.(createEvent({ button: 1, pointer: { x: 100, y: 100 } }))
    })
    act(() => {
      result.current.handlers.onMouseMove?.(createEvent({ button: 1, pointer: { x: 140, y: 120 } }))
    })

    expect(setPosition).toHaveBeenCalledWith({ x: 40, y: 20 })

    act(() => {
      result.current.handlers.onMouseUp?.(createEvent({ button: 1 }))
    })

    expect(useCanvasStore.getState().camera).toEqual({ x: 40, y: 20, scale: 1 })
    expect(result.current.cursor).toBe('cursor-default')
  })

  test('changes the zoom on wheel after the throttle delay', () => {
    const { layerRef } = createLayerRef()
    const { result } = renderHook(() => useCanvasInteraction({ layerRef }))

    act(() => {
      result.current.handlers.onWheel?.(createEvent({ deltaY: -100, pointer: { x: 50, y: 50 } }))
    })

    expect(useCanvasStore.getState().camera.scale).toBe(1)

    act(() => {
      vi.advanceTimersByTime(30)
    })

    expect(useCanvasStore.getState().camera.scale).toBeCloseTo(1.1)
  })

  test('ignores the wheel when the pointer position is unknown', () => {
    const { layerRef } = createLayerRef()
    const { result } = renderHook(() => useCanvasInteraction({ layerRef }))

    act(() => {
      result.current.handlers.onWheel?.(createEvent({ deltaY: 100, pointer: null }))
    })
    act(() => {
      vi.advanceTimersByTime(30)
    })

    expect(useCanvasStore.getState().camera).toEqual({ x: 0, y: 0, scale: 1 })
  })
})
