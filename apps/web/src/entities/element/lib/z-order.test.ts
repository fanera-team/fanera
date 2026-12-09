import { describe, expect, test } from 'vitest'
import { generateKeyBetween, getMaxZ, nextKey, nextZKey } from './z-order'
import type { Element } from '@fanera/contracts'

function element(z: string): Element {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    type: 'shape',
    shape: 'rectangle',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    rotation: 0,
    z,
    createdBy: '11111111-1111-4111-8111-111111111111',
    updatedAt: 0,
    style: {},
  }
}

describe('generateKeyBetween', () => {
  test('returns the smallest key when there are no neighbours', () => {
    const key = generateKeyBetween(null, null)

    expect(key.length).toBeGreaterThan(0)
  })

  test('returns a key greater than the lower neighbour', () => {
    const key = generateKeyBetween('1', null)

    expect(key > '1').toBe(true)
  })

  test('returns a key smaller than the upper neighbour', () => {
    const key = generateKeyBetween(null, '2')

    expect(key < '2').toBe(true)
  })

  test('returns a key strictly between both neighbours', () => {
    const key = generateKeyBetween('1', '2')

    expect(key > '1').toBe(true)
    expect(key < '2').toBe(true)
  })

  test('keeps the order of the whole board when an element is inserted between neighbours', () => {
    const before = generateKeyBetween('1', null)
    const inserted = generateKeyBetween('1', before)
    const after = generateKeyBetween(before, null)

    expect(inserted > '1').toBe(true)
    expect(inserted < before).toBe(true)
    expect(after > before).toBe(true)
  })

  test('inserts a key between the neighbours of a long board', () => {
    const keys = [generateKeyBetween(null, null)]
    for (let index = 0; index < 50; index += 1) {
      keys.push(generateKeyBetween(keys[keys.length - 1], null))
    }

    const inserted = generateKeyBetween(keys[10], keys[11])

    expect(inserted > keys[10]).toBe(true)
    expect(inserted < keys[11]).toBe(true)
  })
})

describe('nextKey', () => {
  test('returns a key greater than the given one', () => {
    expect(nextKey('1') > '1').toBe(true)
    expect(nextKey('z') > 'z').toBe(true)
    expect(nextKey('z1') > 'z1').toBe(true)
  })

  test('returns a key greater than a key outside the digit alphabet', () => {
    expect(nextKey('_') > '_').toBe(true)
    expect(nextKey(':') > ':').toBe(true)
    expect(nextKey('{') > '{').toBe(true)
  })

  test('keeps the keys of a board in order', () => {
    const keys = [generateKeyBetween(null, null)]
    for (let index = 0; index < 100; index += 1) {
      keys.push(nextKey(keys[keys.length - 1]))
    }

    expect([...keys].sort()).toEqual(keys)
  })
})

describe('getMaxZ', () => {
  test('returns null for an empty board', () => {
    expect(getMaxZ([])).toBeNull()
  })

  test('returns the greatest key of the board', () => {
    expect(getMaxZ([element('2'), element('V'), element('1')])).toBe('V')
  })
})

describe('nextZKey', () => {
  test('returns the smallest key for an empty board', () => {
    const key = nextZKey([])

    expect(key.length).toBeGreaterThan(0)
  })

  test('returns a key greater than every key of the board', () => {
    const elements = [element('1'), element('2'), element('3')]

    expect(nextZKey(elements) > '3').toBe(true)
  })

  test('returns a key greater than a key outside the digit alphabet', () => {
    const elements = [element('1'), element('_')]

    expect(nextZKey(elements) > '_').toBe(true)
  })
})
