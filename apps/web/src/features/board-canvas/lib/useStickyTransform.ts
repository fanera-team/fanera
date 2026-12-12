import { useEffect, useRef, useState } from 'react'
import { screenToWorld, type Camera } from '@/entities/canvas'
import { useElementsStore, type BoardSticky } from '@/entities/element'

export type StickyCorner = 'nw' | 'ne' | 'sw' | 'se'
type Operation = 'move' | StickyCorner
type Bounds = Pick<BoardSticky, 'x' | 'y' | 'w' | 'h'>

function resize(sticky: BoardSticky, corner: StickyCorner, dx: number, dy: number): Bounds {
  const radians = (sticky.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const localX = dx * cos + dy * sin
  const localY = dy * cos - dx * sin
  const left = corner.endsWith('w')
  const top = corner.startsWith('n')
  const w = Math.max(Math.min(sticky.w, 32), sticky.w + (left ? -localX : localX))
  const h = Math.max(Math.min(sticky.h, 32), sticky.h + (top ? -localY : localY))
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
  getBounds: (event: PointerEvent) => Bounds
  dragged: boolean
}

export function useStickyTransform() {
  const gesture = useRef<Gesture | null>(null)
  const [preview, setPreview] = useState<{ id: string; bounds: Bounds } | null>(null)
  const [operation, setOperation] = useState<Operation | null>(null)

  useEffect(() => {
    function cancel() {
      if (!gesture.current) return
      gesture.current = null
      setPreview(null)
      setOperation(null)
    }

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
        useElementsStore.getState().updateSticky(current.sticky.id, current.getBounds(event))
      }
      cancel()
    }

    function abortPointer(event: PointerEvent) {
      if (event.pointerId === gesture.current?.pointerId) cancel()
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') cancel()
    }

    window.addEventListener('pointermove', update)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', abortPointer)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointermove', update)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', abortPointer)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  function start(
    event: PointerEvent,
    sticky: BoardSticky,
    operation: Operation,
    content: HTMLDivElement,
    getCamera: () => Camera,
  ) {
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
          ? { x: sticky.x + dx, y: sticky.y + dy, w: sticky.w, h: sticky.h }
          : resize(sticky, operation, dx, dy)
      },
    }
  }

  return { start, preview, operation, isDragging: () => gesture.current?.dragged === true }
}
