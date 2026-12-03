import { describe, expect, test } from 'vitest'
import { getInitial, hasRenderableContent } from './utils'

describe('getInitial', () => {
  test('takes the first letter, trims spaces, and converts it to uppercase', () => {
    expect(getInitial(' мария ')).toBe('М')
  })

  test('prefers the provided initial and converts it to uppercase', () => {
    expect(getInitial('Команда Fanera', 'f')).toBe('F')
  })

  test('preserves a complete emoji', () => {
    expect(getInitial('😀 команда')).toBe('😀')
  })

  test('returns a fallback for empty names and initials', () => {
    expect(getInitial('   ')).toBe('?')
    expect(getInitial('', '  ')).toBe('?')
  })
})

describe('hasRenderableContent', () => {
  test('считает false, пустые строки, null и undefined отсутствующими значениями', () => {
    expect(hasRenderableContent(false)).toBe(false)
    expect(hasRenderableContent('')).toBe(false)
    expect(hasRenderableContent(null)).toBe(false)
    expect(hasRenderableContent(undefined)).toBe(false)
  })

  test('сохраняет остальные значения, включая ноль', () => {
    expect(hasRenderableContent('Design')).toBe(true)
    expect(hasRenderableContent(0)).toBe(true)
  })
})
