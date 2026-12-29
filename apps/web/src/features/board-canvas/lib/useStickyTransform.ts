import { useCallback, useEffect, useRef, useState } from 'react'
import { screenToWorld, type Camera } from '@/entities/canvas'
import {
  STICKY_MIN_SIZE,
  updateBoardElement,
  useElementsStore,
  useOptionalBoardDocument,
  type BoardSticky,
} from '@/entities/element'

import { useGestureCancellation } from './useGestureCancellation'

export type StickyCorner = 'nw' | 'ne' | 'sw' | 'se'
type Operation = 'move' | StickyCorner
type Position = Pick<BoardSticky, 'x' | 'y'>
type Bounds = Position & Pick<BoardSticky, 'w' | 'h'>
type TransformPatch = Partial<Bounds>

function resize(sticky: BoardSticky, corner: StickyCorner, dx: number, dy: number): Bounds {
  const radians = (sticky.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const localX = dx * cos + dy * sin
  const localY = dy * cos - dx * sin
  const left = corner.endsWith('w')
  const top = corner.startsWith('n')
  const w = Math.max(Math.min(sticky.w, STICKY_MIN_SIZE), sticky.w + (left ? -localX : localX))
  const h = Math.max(Math.min(sticky.h, STICKY_MIN_SIZE), sticky.h + (top ? -localY : localY))
  const offsetX = left ? sticky.w - w : 0
  const offsetY = top ? sticky.h - h : 0
  return {
    x: sticky.x + offsetX * cos - offsetY * sin,
    y: sticky.y + offsetX * sin + offsetY * cos,
    w,
    h,
  }
}

interface Gesture {
  pointerId: number
  clientX: number
  clientY: number
  sticky: BoardSticky
  operation: Operation
  getBounds: (event: PointerEvent) => TransformPatch
  dragged: boolean
}

export function useStickyTransform() {
  const store = useElementsStore()
  const document = useOptionalBoardDocument()
  const gesture = useRef<Gesture | null>(null)
  const [preview, setPreview] = useState<{ id: string; bounds: TransformPatch } | null>(null)
  const [operation, setOperation] = useState<Operation | null>(null)

  const cancel = useCallback(() => {
    if (!gesture.current) return
    gesture.current = null
    setPreview(null)
    setOperation(null)
  }, [])
  useGestureCancellation(gesture, cancel)

  useEffect(() => {
    function update(event: PointerEvent) {
      const current = gesture.current
      if (!current || event.pointerId !== current.pointerId) return
      const distance = Math.hypot(event.clientX - current.clientX, event.clientY - current.clientY)
      current.dragged ||= distance >= 4
      if (!current.dragged) return
      setOperation(current.operation)
      setPreview({ id: current.sticky.id, bounds: current.getBounds(event) })
    }

    function finish(event: PointerEvent) {
      const current = gesture.current
      if (!current || event.pointerId !== current.pointerId || event.button !== 0) return
      if (current.dragged) {
        if (document) updateBoardElement(document, current.sticky.id, current.getBounds(event))
        else store.getState().updateSticky(current.sticky.id, current.getBounds(event))
      }
      cancel()
    }

    window.addEventListener('pointermove', update)
    window.addEventListener('pointerup', finish)
    return () => {
      window.removeEventListener('pointermove', update)
      window.removeEventListener('pointerup', finish)
    }
  }, [cancel, document, store])

  const start = useCallback(
    (
      event: PointerEvent,
      sticky: BoardSticky,
      operation: Operation,
      content: HTMLDivElement,
      getCamera: () => Camera,
    ) => {
      if (gesture.current || event.button !== 0 || !event.isPrimary) return
      function worldAt(pointer: PointerEvent) {
        const { left, top } = content.getBoundingClientRect()
        return screenToWorld(getCamera(), pointer.clientX - left, pointer.clientY - top)
      }
      const origin = worldAt(event)
      gesture.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        sticky,
        operation,
        dragged: false,
        getBounds(pointer) {
          const world = worldAt(pointer)
          const dx = world.x - origin.x
          const dy = world.y - origin.y
          return operation === 'move'
            ? { x: sticky.x + dx, y: sticky.y + dy }
            : resize(sticky, operation, dx, dy)
        },
      }
    },
    [],
  )

  return { start, preview, operation, isDragging: () => gesture.current?.dragged === true }
}
