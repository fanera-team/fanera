import { describe, expect, test } from 'vitest'
import { DEFAULT_RECTANGLE_SHAPE } from '../config/elementDefaults'
import { ELEMENT_TYPE, SHAPE_TYPE } from '../model/elementTypes'
import { createRectangleElement } from './factories'

describe('createRectangleElement', () => {
  test('creates a rectangle with default size and style', () => {
    const element = createRectangleElement({ x: 10, y: 20 })

    expect(element.type).toBe(ELEMENT_TYPE.SHAPE)
    expect(element.shapeType).toBe(SHAPE_TYPE.RECTANGLE)
    expect(element.x).toBe(10)
    expect(element.y).toBe(20)
    expect(element.width).toBe(DEFAULT_RECTANGLE_SHAPE.width)
    expect(element.height).toBe(DEFAULT_RECTANGLE_SHAPE.height)
    expect(element.fill).toBe(DEFAULT_RECTANGLE_SHAPE.fill)
    expect(element.stroke).toBe(DEFAULT_RECTANGLE_SHAPE.stroke)
    expect(element.rotation).toBe(0)
  })

  test('overrides default size and style with passed values', () => {
    const element = createRectangleElement({
      x: 0,
      y: 0,
      width: 120,
      height: 80,
      fill: '#ffe99e',
      stroke: '#333333',
      rotation: 45,
    })

    expect(element.width).toBe(120)
    expect(element.height).toBe(80)
    expect(element.fill).toBe('#ffe99e')
    expect(element.stroke).toBe('#333333')
    expect(element.rotation).toBe(45)
  })

  test('generates a unique id for every element', () => {
    const first = createRectangleElement({ x: 0, y: 0 })
    const second = createRectangleElement({ x: 0, y: 0 })

    expect(first.id).toBeTypeOf('string')
    expect(first.id.length).toBeGreaterThan(0)
    expect(first.id).not.toBe(second.id)
  })
})
