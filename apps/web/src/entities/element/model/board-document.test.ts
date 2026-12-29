import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import type { BoardSticky } from './board-element'
import {
  BoardDocumentContext,
  addBoardElement,
  createBoardDocument,
  deleteBoardElement,
  getBoardElements,
  moveBoardSticky,
  updateBoardElement,
  useBoardElementsYjs,
  type BoardDocument,
} from './board-document'

const CREATED_BY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const STICKY_A = '11111111-1111-4111-8111-111111111111'
const STICKY_B = '22222222-2222-4222-8222-222222222222'
const STICKY_C = '33333333-3333-4333-8333-333333333333'
const BASE_UPDATED_AT = 1

function sticky(id: string, z: string, text = `text-${id}`): BoardSticky {
  return {
    id,
    type: 'sticky',
    x: 0,
    y: 0,
    w: 120,
    h: 120,
    rotation: 0,
    z,
    createdBy: CREATED_BY,
    updatedAt: BASE_UPDATED_AT,
    opacity: 1,
    verticalAlign: 'middle',
    style: { fill: '#ffffff' },
    text,
  }
}

function elementOf(document: BoardDocument, id: string) {
  const element = document.elements.get(id)
  if (!element) throw new Error(`Element ${id} not found`)
  return element
}

function readSticky(document: BoardDocument, id: string) {
  return elementOf(document, id).toJSON() as BoardSticky
}

describe('board document', () => {
  it('uses the contract roots and stores elements as maps with Y.Text', () => {
    const document = createBoardDocument('board-id')
    const json = document.doc.toJSON()

    expect(document.boardId).toBe('board-id')
    expect(json).toHaveProperty('meta')
    expect(json).not.toHaveProperty('metadata')
    expect(document.meta).toBeInstanceOf(Y.Map)
    expect(document.elements).toBeInstanceOf(Y.Map)

    addBoardElement(document, sticky(STICKY_A, '1'))

    const element = elementOf(document, STICKY_A)
    const text = element.get('text')
    expect(element).toBeInstanceOf(Y.Map)
    expect(element.get('style')).toBeInstanceOf(Y.Map)
    expect(text).toBeInstanceOf(Y.Text)
    expect((text as Y.Text).toString()).toBe(`text-${STICKY_A}`)
    expect(element.toJSON()).toEqual(sticky(STICKY_A, '1'))
  })

  it('updates fields in place and changes only the differing text range inside Y.Text', () => {
    const document = createBoardDocument('board-id')
    addBoardElement(document, sticky(STICKY_A, '1'))
    const element = elementOf(document, STICKY_A)
    const style = element.get('style')
    const text = element.get('text')
    expect(style).toBeInstanceOf(Y.Map)
    expect(text).toBeInstanceOf(Y.Text)

    updateBoardElement(document, STICKY_A, {
      x: 42,
      text: 'updated',
      style: { color: '#000000' },
    })

    expect(element.get('x')).toBe(42)
    expect(element.get('w')).toBe(120)
    expect(element.get('style')).toBe(style)
    expect((style as Y.Map<unknown>).toJSON()).toEqual({
      fill: '#ffffff',
      color: '#000000',
    })
    expect(element.get('text')).toBe(text)
    expect((text as Y.Text).toString()).toBe('updated')
    expect(element.get('updatedAt')).toBeGreaterThan(BASE_UPDATED_AT)
  })

  it('merges concurrent character appends to Y.Text without losing either insertion', () => {
    const first = createBoardDocument('board-id')
    const second = createBoardDocument('board-id')
    const initialText = 'shared prefix'
    addBoardElement(first, sticky(STICKY_A, '1', initialText))
    Y.applyUpdate(second.doc, Y.encodeStateAsUpdate(first.doc))

    updateBoardElement(first, STICKY_A, { text: `${initialText}a` })
    updateBoardElement(second, STICKY_A, { text: `${initialText}b` })

    const updateFromFirst = Y.encodeStateAsUpdate(first.doc)
    const updateFromSecond = Y.encodeStateAsUpdate(second.doc)
    Y.applyUpdate(second.doc, updateFromFirst)
    Y.applyUpdate(first.doc, updateFromSecond)

    const firstText = (elementOf(first, STICKY_A).get('text') as Y.Text).toString()
    const secondText = (elementOf(second, STICKY_A).get('text') as Y.Text).toString()
    expect(firstText).toBe(secondText)
    expect(firstText.slice(0, initialText.length)).toBe(initialText)
    expect([...firstText.slice(initialText.length)].sort()).toEqual(['a', 'b'])
  })

  it('merges concurrent changes to different fields of the same element', () => {
    const first = createBoardDocument('board-id')
    const second = createBoardDocument('board-id')
    addBoardElement(first, sticky(STICKY_A, '1'))
    Y.applyUpdate(second.doc, Y.encodeStateAsUpdate(first.doc))

    updateBoardElement(first, STICKY_A, { x: 42 })
    updateBoardElement(second, STICKY_A, { style: { color: '#000000' } })

    const updateFromFirst = Y.encodeStateAsUpdate(first.doc)
    const updateFromSecond = Y.encodeStateAsUpdate(second.doc)
    Y.applyUpdate(second.doc, updateFromFirst)
    Y.applyUpdate(first.doc, updateFromSecond)

    for (const document of [first, second]) {
      const element = readSticky(document, STICKY_A)
      expect(element.x).toBe(42)
      expect(element.style.fill).toBe('#ffffff')
      expect(element.style.color).toBe('#000000')
    }
  })

  it('merges concurrent changes to different style fields of the same element', () => {
    const first = createBoardDocument('board-id')
    const second = createBoardDocument('board-id')
    addBoardElement(first, sticky(STICKY_A, '1'))
    Y.applyUpdate(second.doc, Y.encodeStateAsUpdate(first.doc))

    updateBoardElement(first, STICKY_A, { style: { fill: '#000000' } })
    updateBoardElement(second, STICKY_A, { style: { fontSize: 24 } })

    const updateFromFirst = Y.encodeStateAsUpdate(first.doc)
    const updateFromSecond = Y.encodeStateAsUpdate(second.doc)
    Y.applyUpdate(second.doc, updateFromFirst)
    Y.applyUpdate(first.doc, updateFromSecond)

    for (const document of [first, second]) {
      const element = readSticky(document, STICKY_A)
      expect(element.style.fill).toBe('#000000')
      expect(element.style.fontSize).toBe(24)
    }
  })

  it('reuses models of unchanged elements when one element changes', () => {
    const document = createBoardDocument('board-id')
    addBoardElement(document, sticky(STICKY_A, '1'))
    addBoardElement(document, sticky(STICKY_B, '2'))

    const before = getBoardElements(document)
    const beforeA = before.find((element) => element.id === STICKY_A)
    const beforeB = before.find((element) => element.id === STICKY_B)

    updateBoardElement(document, STICKY_A, {
      text: 'updated',
      style: { fill: '#000000' },
    })

    const after = getBoardElements(document)
    expect(after.find((element) => element.id === STICKY_A)).not.toBe(beforeA)
    expect(after.find((element) => element.id === STICKY_B)).toBe(beforeB)
    expect(after.find((element) => element.id === STICKY_A)).toMatchObject({
      text: 'updated',
      style: { fill: '#000000' },
    })
  })

  it('moves a sticky by changing z while keeping its other fields', () => {
    const document = createBoardDocument('board-id')
    addBoardElement(document, sticky(STICKY_A, '1'))
    addBoardElement(document, sticky(STICKY_B, '2'))
    addBoardElement(document, sticky(STICKY_C, '3'))

    moveBoardSticky(document, STICKY_B, 'front')

    const sorted = Array.from(document.elements.values(), (element) => element.toJSON())
      .map((element) => element as BoardSticky)
      .sort((first, second) => (first.z < second.z ? -1 : first.z > second.z ? 1 : 0))

    expect(sorted.map((element) => element.id)).toEqual([STICKY_A, STICKY_C, STICKY_B])
    expect(elementOf(document, STICKY_B).get('text')).toBeInstanceOf(Y.Text)
    expect(readSticky(document, STICKY_B).style).toEqual({ fill: '#ffffff' })
  })

  it('deletes an element from the elements map', () => {
    const document = createBoardDocument('board-id')
    addBoardElement(document, sticky(STICKY_A, '1'))

    deleteBoardElement(document, STICKY_A)

    expect(document.elements.has(STICKY_A)).toBe(false)
  })
})

describe('useBoardElementsYjs', () => {
  function wrapperFor(document: BoardDocument) {
    return function Wrapper({ children }: { children: ReactNode }) {
      return createElement(BoardDocumentContext, { value: document }, children)
    }
  }

  it('returns plain elements and rerenders when the document changes', () => {
    const document = createBoardDocument('board-id')
    const { result } = renderHook(() => useBoardElementsYjs(), {
      wrapper: wrapperFor(document),
    })

    expect(result.current).toEqual([])

    act(() => addBoardElement(document, sticky(STICKY_A, '1')))
    expect(result.current).toEqual([sticky(STICKY_A, '1')])

    act(() => updateBoardElement(document, STICKY_A, { text: 'updated' }))
    expect(result.current?.[0]).toMatchObject({ id: STICKY_A, text: 'updated' })
  })

  it('keeps references to unchanged element models when one element changes', () => {
    const document = createBoardDocument('board-id')
    const { result } = renderHook(() => useBoardElementsYjs(), {
      wrapper: wrapperFor(document),
    })

    act(() => {
      addBoardElement(document, sticky(STICKY_A, '1'))
      addBoardElement(document, sticky(STICKY_B, '2'))
    })

    const before = result.current
    const beforeA = before?.find((element) => element.id === STICKY_A)
    const beforeB = before?.find((element) => element.id === STICKY_B)

    act(() => updateBoardElement(document, STICKY_A, { text: 'updated' }))

    const after = result.current
    expect(after?.find((element) => element.id === STICKY_A)).not.toBe(beforeA)
    expect(after?.find((element) => element.id === STICKY_B)).toBe(beforeB)
  })
})
