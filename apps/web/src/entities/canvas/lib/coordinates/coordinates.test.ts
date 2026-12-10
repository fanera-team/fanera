import type { Camera } from '../../model/canvas-store'
import { screenToWorld, worldToScreen } from './coordinates'
import { describe, expect, test } from 'vitest'

describe('coordinate conversation', () => {
  test('screenToWorld', () => {
    const camera: Camera = {
      scale: 1.25,
      x: 800,
      y: 600,
    }
    const screenX = 400
    const screenY = 300
    expect(screenToWorld(camera, screenX, screenY)).toEqual({ x: -320, y: -240 })
  })
  test('worldToScreen', () => {
    const camera: Camera = {
      scale: 1.25,
      x: 800,
      y: 600,
    }
    const worldX = 400
    const worldY = 300
    expect(worldToScreen(camera, worldX, worldY)).toEqual({ x: 1300, y: 975 })
  })
})
