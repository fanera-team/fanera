import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ElementsContext, createElementsStore, createStickyElement } from '@/entities/element'
import { useStickyTransform } from './useStickyTransform'

const CAMERA = { x: 0, y: 0, scale: 1 }
const CREATED_BY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function pointerEvent(type: string, init: PointerEventInit): PointerEvent {
  return new PointerEvent(type, {
    pointerId: 1,
    button: 0,
    isPrimary: true,
    clientX: 0,
    clientY: 0,
    ...init,
  })
}

function stageContent() {
  return {
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  } as unknown as HTMLDivElement
}

describe('useStickyTransform', () => {
  it('does not overwrite a remote resize when a move ends', () => {
    const store = createElementsStore()
    const sticky = createStickyElement({
      x: 10,
      y: 20,
      w: 300,
      h: 300,
      z: '1',
      createdBy: CREATED_BY,
    })
    store.getState().addElement(sticky)
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(ElementsContext, { value: store }, children)
    const { result } = renderHook(() => useStickyTransform(), { wrapper })
    const content = stageContent()

    act(() => {
      result.current.start(
        pointerEvent('pointerdown', { clientX: 100, clientY: 100 }),
        sticky,
        'move',
        content,
        () => CAMERA,
      )
    })
    act(() => {
      window.dispatchEvent(pointerEvent('pointermove', { clientX: 120, clientY: 100 }))
    })

    // Другой участник меняет размер, пока пользователь ещё двигает sticky.
    act(() => {
      store.getState().updateSticky(sticky.id, { w: 400, h: 350 })
    })
    act(() => {
      window.dispatchEvent(pointerEvent('pointerup', { clientX: 130, clientY: 100 }))
    })

    expect(store.getState().elements.find((element) => element.id === sticky.id)).toMatchObject({
      x: 40,
      y: 20,
      w: 400,
      h: 350,
    })
  })
})
