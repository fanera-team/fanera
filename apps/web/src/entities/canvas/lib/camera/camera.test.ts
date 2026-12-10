import type { Camera } from '@/entities/canvas'
import {
  getClampedScale,
  panCameraToPointer,
  zoomCameraByWheel,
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

  test('zoomCameraToPointer keeps the point under the pointer in place', () => {
    const camera: Camera = {
      scale: 2,
      x: 100,
      y: 50,
    }
    const pointer: Vector2d = {
      x: 300,
      y: 150,
    }

    const zoomed = zoomCameraToPointer(camera, pointer, 4)

    expect(zoomed).toEqual({ x: -100, y: -50, scale: 4 })
  })

  test('zoomCameraToMiddle keeps the point in the middle in place', () => {
    const camera: Camera = {
      scale: 2,
      x: 100,
      y: 50,
    }
    const containerSize = {
      width: 600,
      height: 300,
    }

    const zoomed = zoomCameraToMiddle(camera, containerSize, 4)

    expect(zoomed).toEqual({ x: -100, y: -50, scale: 4 })
  })
})

describe('scale after the wheel', () => {
  test('zooms in when the wheel scrolls up', () => {
    expect(zoomCameraByWheel(1, -100)).toBeCloseTo(1.1)
  })

  test('zooms out when the wheel scrolls down', () => {
    expect(zoomCameraByWheel(1, 100)).toBeCloseTo(1 / 1.1)
  })

  test('keeps the scale when there is no vertical movement', () => {
    expect(zoomCameraByWheel(1, 0)).toBe(1)
    expect(zoomCameraByWheel(2.5, 0)).toBe(2.5)
  })

  test('keeps the scale inside the allowed range', () => {
    expect(zoomCameraByWheel(CAMERA_ZOOM_CONFIG.max, -100)).toBe(CAMERA_ZOOM_CONFIG.max)
    expect(zoomCameraByWheel(CAMERA_ZOOM_CONFIG.min, 100)).toBe(CAMERA_ZOOM_CONFIG.min)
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
