import { describe, expect, test } from 'vitest'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { Vector2d } from 'konva/lib/types'
import { getPointerPosition } from './pointer'

interface FakeStage {
  getPointerPosition: () => Vector2d | null | undefined
}

function createEvent(stage?: FakeStage | null) {
  return {
    currentTarget: {
      getStage: () => stage,
    },
  } as unknown as KonvaEventObject<MouseEvent>
}

describe('getPointerPosition', () => {
  test('returns the pointer position of the stage', () => {
    const position = { x: 120, y: 240 }
    const event = createEvent({ getPointerPosition: () => position })

    expect(getPointerPosition(event)).toEqual(position)
  })

  test('returns null when the node has no stage', () => {
    expect(getPointerPosition(createEvent())).toBeNull()
    expect(getPointerPosition(createEvent(null))).toBeNull()
  })

  test('returns null when the stage has no pointer position', () => {
    expect(getPointerPosition(createEvent({ getPointerPosition: () => null }))).toBeNull()
    expect(getPointerPosition(createEvent({ getPointerPosition: () => undefined }))).toBeNull()
  })
})
