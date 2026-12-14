import { useCallback, useEffect, useRef } from 'react'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { Rect } from 'konva/lib/shapes/Rect'
import type { Vector2d } from 'konva/lib/types'
import { screenToWorld, type Camera } from '@/entities/canvas'
import { STICKY_DEFAULT_SIZE, STICKY_MIN_SIZE, type BoardSticky } from '@/entities/element'
import { getPointerPosition } from './pointer/pointer'

import { useGestureCancellation } from './useGestureCancellation'

const DRAG_THRESHOLD = 5

type StickyBounds = Pick<BoardSticky, 'x' | 'y' | 'w' | 'h'>

interface Placement {
  pointerId: number
  screen: Vector2d
  world: Vector2d
  dragged: boolean
}

function dragBounds(start: Vector2d, end: Vector2d): StickyBounds {
  const w = Math.max(STICKY_MIN_SIZE, Math.abs(end.x - start.x))
  const h = Math.max(STICKY_MIN_SIZE, Math.abs(end.y - start.y))
  return {
    x: end.x < start.x ? start.x - w : start.x,
    y: end.y < start.y ? start.y - h : start.y,
    w,
    h,
  }
}

interface UseStickyPlacementOptions {
  enabled: boolean
  stageContent: HTMLDivElement | null
  getCamera: () => Camera
  onPlace: (bounds: StickyBounds) => void
}

export function useStickyPlacement({
  enabled,
  stageContent,
  getCamera,
  onPlace,
}: UseStickyPlacementOptions) {
  const gesture = useRef<Placement | null>(null)
  const previewRef = useRef<Rect>(null)

  const cancel = useCallback(() => {
    if (!gesture.current) return
    gesture.current = null
    previewRef.current?.hide()
    previewRef.current?.getLayer()?.batchDraw()
  }, [])

  const cancelPointer = useGestureCancellation(gesture, cancel, enabled)

  useEffect(() => {
    if (!enabled) return
    // Konva finishes a placement first. A remaining pointerup happened outside the stage.
    stageContent?.addEventListener('pointerleave', cancelPointer)
    window.addEventListener('pointerup', cancelPointer)
    return () => {
      cancel()
      stageContent?.removeEventListener('pointerleave', cancelPointer)
      window.removeEventListener('pointerup', cancelPointer)
    }
  }, [enabled, stageContent, cancel, cancelPointer])

  function start(event: KonvaEventObject<PointerEvent>) {
    if (
      !enabled ||
      gesture.current ||
      event.evt.button !== 0 ||
      !event.evt.isPrimary ||
      event.target !== event.currentTarget
    )
      return
    const screen = getPointerPosition(event)
    if (!screen) return
    gesture.current = {
      pointerId: event.evt.pointerId,
      screen,
      world: screenToWorld(getCamera(), screen.x, screen.y),
      dragged: false,
    }
  }

  function boundsAt(event: KonvaEventObject<PointerEvent>) {
    const placement = gesture.current
    if (!placement || event.evt.pointerId !== placement.pointerId) return
    const screen = getPointerPosition(event)
    const stage = event.currentTarget.getStage()
    if (
      !screen ||
      !stage ||
      screen.x < 0 ||
      screen.y < 0 ||
      screen.x >= stage.width() ||
      screen.y >= stage.height()
    ) {
      cancel()
      return
    }

    const distance = Math.hypot(screen.x - placement.screen.x, screen.y - placement.screen.y)
    placement.dragged ||= distance >= DRAG_THRESHOLD
    if (!placement.dragged) {
      return { ...placement.world, w: STICKY_DEFAULT_SIZE, h: STICKY_DEFAULT_SIZE }
    }
    if (distance < DRAG_THRESHOLD) return
    return dragBounds(placement.world, screenToWorld(getCamera(), screen.x, screen.y))
  }

  function move(event: KonvaEventObject<PointerEvent>) {
    if (event.evt.pointerId !== gesture.current?.pointerId) return
    const bounds = boundsAt(event)
    const preview = previewRef.current
    if (!preview) return
    if (gesture.current?.dragged && bounds) {
      preview.setAttrs({
        x: bounds.x,
        y: bounds.y,
        width: bounds.w,
        height: bounds.h,
        visible: true,
      })
    } else {
      preview.hide()
    }
    preview.getLayer()?.batchDraw()
  }

  function finish(event: KonvaEventObject<PointerEvent>) {
    if (event.evt.type !== 'pointerup' || event.evt.pointerId !== gesture.current?.pointerId) return
    const bounds = boundsAt(event)
    cancel()
    if (bounds) onPlace(bounds)
  }

  return { previewRef, cancel, start, move, finish }
}
