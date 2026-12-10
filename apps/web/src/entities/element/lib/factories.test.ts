import { describe, expect, test } from 'vitest'
import { ElementEnum, ShapeEnum, elementSchema } from '@fanera/contracts'
import { DEFAULT_SHAPE_SIZE, DEFAULT_SHAPE_STYLE } from '../config/elementDefaults'
import { createShapeElement } from './factories'

const USER_ID = '11111111-1111-4111-8111-111111111111'

describe('createShapeElement', () => {
  test('creates a rectangle with default size and style', () => {
    const element = createShapeElement({ x: 10, y: 20, z: '1', createdBy: USER_ID })

    expect(element.type).toBe(ElementEnum.SHAPE)
    expect(element.shape).toBe(ShapeEnum.RECTANGLE)
    expect(element.x).toBe(10)
    expect(element.y).toBe(20)
    expect(element.w).toBe(DEFAULT_SHAPE_SIZE.w)
    expect(element.h).toBe(DEFAULT_SHAPE_SIZE.h)
    expect(element.style.fill).toBe(DEFAULT_SHAPE_STYLE.fill)
    expect(element.style.stroke).toBe(DEFAULT_SHAPE_STYLE.stroke)
    expect(element.rotation).toBe(0)
  })

  test('keeps the order key, the author and the time of the change', () => {
    const element = createShapeElement({ x: 0, y: 0, z: 'V', createdBy: USER_ID })

    expect(element.z).toBe('V')
    expect(element.createdBy).toBe(USER_ID)
    expect(element.updatedAt).toBeTypeOf('number')
  })

  test('overrides default size and style with passed values', () => {
    const element = createShapeElement({
      x: 0,
      y: 0,
      z: '1',
      createdBy: USER_ID,
      w: 120,
      h: 80,
      fill: '#ffe99e',
      stroke: '#333333',
      rotation: 45,
    })

    expect(element.w).toBe(120)
    expect(element.h).toBe(80)
    expect(element.style.fill).toBe('#ffe99e')
    expect(element.style.stroke).toBe('#333333')
    expect(element.rotation).toBe(45)
  })

  test('generates a unique id for every element', () => {
    const first = createShapeElement({ x: 0, y: 0, z: '1', createdBy: USER_ID })
    const second = createShapeElement({ x: 0, y: 0, z: '2', createdBy: USER_ID })

    expect(first.id).toBeTypeOf('string')
    expect(first.id.length).toBeGreaterThan(0)
    expect(first.id).not.toBe(second.id)
  })

  test('creates an element that passes the contract schema', () => {
    const element = createShapeElement({ x: 10, y: 20, z: '1', createdBy: USER_ID })

    expect(() => elementSchema.parse(element)).not.toThrow()
  })
})
