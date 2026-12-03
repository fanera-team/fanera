import type { KonvaEventObject } from 'konva/lib/Node'
import type { Vector2d } from 'konva/lib/types'
import { panCameraToPointer, zoomCameraByWheel, zoomCameraToPointer } from '@/entities/canvas'
import type { Layer as LayerType } from 'konva/lib/Layer'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { KonvaNodeEvents } from 'react-konva'
import { useCanvasStore, type Camera } from '@/entities/canvas'
import { getPointerPosition } from '../pointer/pointer'
import { throttle } from '@/shared/lib/throttle'
import { CAMERA_THROTTLE_MS, CAMERA_THROTTLE_OPTIONS, PAN_MOUSE_BUTTON } from '../../config/camera'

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
}

export function useCanvasInteraction({
  layerRef,
}: UseCanvasInteractionParams): UseCanvasInteractionReturn {
  const camera = useCanvasStore((state) => state.camera)
  const setCamera = useCanvasStore((state) => state.setCamera)

  const [isPanning, setIsPanning] = useState(false)
  const dragStart = useRef<Vector2d>({ x: 0, y: 0 })
  const cameraStart = useRef<Camera>({ x: 0, y: 0, scale: 1 })

  const throttledSetCamera = useMemo(
    () => throttle(setCamera, CAMERA_THROTTLE_MS, CAMERA_THROTTLE_OPTIONS),
    [setCamera],
  )

  useEffect(() => {
    return () => throttledSetCamera.cancel()
  }, [throttledSetCamera])

  const handleMouseDown = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      const pointerPos = getPointerPosition(e)
      if (!pointerPos) return

      const isMiddleButton = e.evt.button === PAN_MOUSE_BUTTON
      if (!isMiddleButton) return

      setIsPanning(true)
      dragStart.current = pointerPos
      cameraStart.current = { ...camera }
    },
    [camera],
  )

  const handleMouseMove = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      if (!isPanning) return

      const pointerPos = getPointerPosition(e)
      if (!pointerPos) return

      const pannedCamera = panCameraToPointer(cameraStart.current, dragStart.current, pointerPos)

      layerRef.current?.setPosition({ x: pannedCamera.x, y: pannedCamera.y })
      layerRef.current?.batchDraw()
    },
    [isPanning, layerRef],
  )

  const handleMouseUp = useCallback(() => {
    if (!isPanning) return

    setIsPanning(false)
    throttledSetCamera.flush()
    setCamera({
      ...camera,
      ...layerRef.current?.getPosition(),
    })
  }, [camera, isPanning, layerRef, setCamera, throttledSetCamera])

  const wheelHandle = useCallback(
    (e: KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault()

      const pointerPos = getPointerPosition(e)
      if (!pointerPos) return

      const newScale = zoomCameraByWheel(camera.scale, e.evt.deltaY)

      throttledSetCamera(zoomCameraToPointer(camera, pointerPos, newScale))
    },
    [camera, throttledSetCamera],
  )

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
