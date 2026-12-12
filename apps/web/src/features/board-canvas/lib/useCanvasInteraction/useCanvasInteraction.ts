import type { KonvaEventObject } from 'konva/lib/Node'
import type { Vector2d } from 'konva/lib/types'
import {
  cameraController,
  panCameraToPointer,
  zoomCameraByWheel,
  zoomCameraToPointer,
} from '@/entities/canvas'
import type { Layer as LayerType } from 'konva/lib/Layer'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { KonvaNodeEvents } from 'react-konva'
import { useCanvasStore, type Camera } from '@/entities/canvas'
import { getPointerPosition } from '../pointer/pointer'
import { PAN_MOUSE_BUTTON } from '../../config/camera'

type UseCanvasInteractionReturn = {
  camera: Camera
  cursor: string
  handlers: Pick<
    KonvaNodeEvents,
    'onMouseDown' | 'onMouseMove' | 'onMouseUp' | 'onMouseLeave' | 'onWheel'
  >
}

interface UseCanvasInteractionParams {
  layerRef: RefObject<LayerType | null>
  onCameraApplied?: (camera: Camera) => void
}

function applyLayer(layer: LayerType | null, camera: Camera) {
  if (!layer) return

  layer.position({ x: camera.x, y: camera.y })
  layer.scale({ x: camera.scale, y: camera.scale })
  layer.batchDraw()
}

export function useCanvasInteraction({
  layerRef,
  onCameraApplied,
}: UseCanvasInteractionParams): UseCanvasInteractionReturn {
  const camera = useCanvasStore((state) => state.camera)

  const [isPanning, setIsPanning] = useState(false)
  const lastPointer = useRef<Vector2d | null>(null)

  useEffect(() => {
    return () => cameraController.cancel()
  }, [])

  useEffect(() => {
    if (!isPanning) return

    const target = cameraController.getTarget()
    applyLayer(layerRef.current, target)
    onCameraApplied?.(target)
  })

  const handleMouseDown = useCallback((e: KonvaEventObject<MouseEvent>) => {
    const pointerPos = getPointerPosition(e)
    if (!pointerPos) return

    const isMiddleButton = e.evt.button === PAN_MOUSE_BUTTON
    if (!isMiddleButton) return

    e.evt.preventDefault()
    setIsPanning(true)
    lastPointer.current = pointerPos
  }, [])

  const handleMouseMove = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      if (!isPanning) return

      const pointerPos = getPointerPosition(e)
      if (!pointerPos) return

      const previousPointer = lastPointer.current
      if (!previousPointer) return

      const target = cameraController.getTarget()
      const pannedCamera = panCameraToPointer(target, previousPointer, pointerPos)

      cameraController.setTarget(pannedCamera)
      applyLayer(layerRef.current, pannedCamera)
      onCameraApplied?.(pannedCamera)
      lastPointer.current = pointerPos
    },
    [isPanning, layerRef, onCameraApplied],
  )

  const handleMouseUp = useCallback(() => {
    if (!isPanning) return

    setIsPanning(false)
    lastPointer.current = null
    cameraController.commit(cameraController.getTarget())
  }, [isPanning])

  const wheelHandle = useCallback((e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()

    const pointerPos = getPointerPosition(e)
    if (!pointerPos) return

    const target = cameraController.getTarget()
    const newScale = zoomCameraByWheel(target.scale, e.evt.deltaY)

    if (newScale === target.scale) return

    cameraController.schedule(zoomCameraToPointer(target, pointerPos, newScale))
    lastPointer.current = pointerPos
  }, [])

  const handleMouseLeave = handleMouseUp

  const handlers = useMemo(() => {
    return {
      onMouseDown: handleMouseDown,
      onMouseMove: handleMouseMove,
      onMouseUp: handleMouseUp,
      onMouseLeave: handleMouseLeave,
      onWheel: wheelHandle,
    }
  }, [handleMouseDown, handleMouseLeave, handleMouseMove, handleMouseUp, wheelHandle])

  return {
    camera,
    cursor: isPanning ? 'cursor-grabbing' : 'cursor-default',
    handlers,
  }
}
