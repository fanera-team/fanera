import type { Camera } from '@/entities/canvas'
import {
  getClampedScale,
  panCameraToPointer,
  zoomCameraToMiddle,
  zoomCameraToPointer,
} from './camera'
import { describe, expect, test } from 'vitest'
import type { Vector2d } from 'konva/lib/types'
import { CAMERA_ZOOM_CONFIG } from '../../config/camera'

describe('camera coordinates after zoom', () => {
  test('zoomCameraToPointer', () => {
    const camera: Camera = {
      scale: 1,
      x: 800,
      y: 600,
    }
    const pointer: Vector2d = {
      x: 400,
      y: 300,
    }
    const newScale = 1.25
    expect(zoomCameraToPointer(camera, pointer, newScale)).toEqual({ x: 900, y: 675, scale: 1.25 })
  })
  test('zoomCameraToMiddle', () => {
    const camera: Camera = {
      scale: 1,
      x: 800,
      y: 600,
    }
    const containerSize = {
      width: 800,
      height: 600,
    }
    const newScale = 1.25
    expect(zoomCameraToMiddle(camera, containerSize, newScale)).toEqual({
      x: 900,
      y: 675,
      scale: 1.25,
    })
  })
})

describe('clamped scale', () => {
  test('scale in range', () => {
    expect(getClampedScale(3)).toBe(3)
  })
  test('keeps scale unchanged at range boundaries', () => {
    expect(getClampedScale(CAMERA_ZOOM_CONFIG.max)).toBe(CAMERA_ZOOM_CONFIG.max)
    expect(getClampedScale(CAMERA_ZOOM_CONFIG.min)).toBe(CAMERA_ZOOM_CONFIG.min)
  })
  test('scale greater than max', () => {
    expect(getClampedScale(100)).toBe(CAMERA_ZOOM_CONFIG.max)
  })
  test('scale smaller than min', () => {
    expect(getClampedScale(0.01)).toBe(CAMERA_ZOOM_CONFIG.min)
  })
})

describe('camera coordinates after pan', () => {
  const camera: Camera = {
    scale: 1,
    x: 800,
    y: 600,
  }
  const dragStart: Vector2d = {
    x: 400,
    y: 300,
  }

  test('moves the camera by the drag offset', () => {
    const pointer: Vector2d = {
      x: 450,
      y: 320,
    }

    expect(panCameraToPointer(camera, dragStart, pointer)).toEqual({ x: 850, y: 620, scale: 1 })
  })

  test('keeps the camera in place when the pointer did not move', () => {
    expect(panCameraToPointer(camera, dragStart, dragStart)).toEqual({ x: 800, y: 600, scale: 1 })
  })

  test('keeps the zoom of the camera', () => {
    const zoomedCamera: Camera = {
      scale: 2,
      x: 800,
      y: 600,
    }
    const pointer: Vector2d = {
      x: 450,
      y: 320,
    }

    expect(panCameraToPointer(zoomedCamera, dragStart, pointer)).toEqual({
      x: 850,
      y: 620,
      scale: 2,
    })
  })
})
