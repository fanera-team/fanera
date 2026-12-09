import { screenToWorld } from '../coordinates/coordinates'
import { CAMERA_ZOOM_CONFIG } from '../../config/camera'
import type { Camera } from '../../model/canvas-store'
import type { Vector2d } from 'konva/lib/types'

export function zoomCameraToPointer(camera: Camera, pointer: Vector2d, newScale: number): Camera {
  const worldPoint = screenToWorld(camera, pointer.x, pointer.y)

  return {
    x: pointer.x - worldPoint.x * newScale,
    y: pointer.y - worldPoint.y * newScale,
    scale: newScale,
  }
}

export function zoomCameraToMiddle(
  camera: Camera,
  containerSize: { width: number; height: number },
  newScale: number,
): Camera {
  const xMiddlePointer = containerSize.width / 2
  const yMiddlePointer = containerSize.height / 2
  const worldPoint = screenToWorld(camera, xMiddlePointer, yMiddlePointer)

  return {
    x: xMiddlePointer - worldPoint.x * newScale,
    y: yMiddlePointer - worldPoint.y * newScale,
    scale: newScale,
  }
}

export function zoomCameraByWheel(scale: number, deltaY: number): number {
  if (deltaY === 0) return scale
  const direction = deltaY > 0 ? -1 : 1

  const newScale =
    direction > 0 ? scale * CAMERA_ZOOM_CONFIG.scaleFactor : scale / CAMERA_ZOOM_CONFIG.scaleFactor

  const clampedScale = getClampedScale(newScale)
  return clampedScale
}

export function getClampedScale(newScale: number) {
  return Math.max(CAMERA_ZOOM_CONFIG.min, Math.min(newScale, CAMERA_ZOOM_CONFIG.max))
}

export function panCameraToPointer(camera: Camera, dragStart: Vector2d, pointer: Vector2d): Camera {
  return {
    x: camera.x + (pointer.x - dragStart.x),
    y: camera.y + (pointer.y - dragStart.y),
    scale: camera.scale,
  }
}
