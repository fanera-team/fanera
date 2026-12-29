import { createContext, useContext } from 'react'
import { createStore, type StateCreator } from 'zustand'
import { ElementEnum } from '@fanera/contracts'
import type { BoardElement, StickyPatch } from './board-element'
import { compareByZ, getLayerDestination, nextZKeyFrom, type LayerMove } from '../lib/z-order'

interface ElementsState {
  elements: BoardElement[]
  readOnly: boolean
  setReadOnly: (readOnly: boolean) => void
  addElement: (element: BoardElement) => void
  addElements: (elements: BoardElement[]) => void
  removeElement: (id: string) => void
  updateSticky: (id: string, patch: StickyPatch) => void
  moveSticky: (id: string, move: LayerMove) => void
}

const initializeElements: StateCreator<ElementsState> = (set) => ({
  elements: [],
  readOnly: false,
  setReadOnly: (readOnly) => set({ readOnly }),
  addElement: (element) => set((state) => ({ elements: [...state.elements, element] })),
  addElements: (elements) => set((state) => ({ elements: [...state.elements, ...elements] })),
  removeElement: (id) =>
    set((state) => ({ elements: state.elements.filter((element) => element.id !== id) })),
  updateSticky: (id, patch) =>
    set(({ elements }) => ({
      elements: elements.map((element) =>
        element.id === id && element.type === ElementEnum.STICKY
          ? {
              ...element,
              ...patch,
              style: { ...element.style, ...patch.style },
              updatedAt: Date.now(),
            }
          : element,
      ),
    })),
  moveSticky: (id, move) =>
    set((state) => {
      const sorted = [...state.elements].sort(compareByZ)
      const index = sorted.findIndex(
        (element) => element.id === id && element.type === ElementEnum.STICKY,
      )
      if (index < 0) return state
      const destination = getLayerDestination(move, index, sorted.length - 1)
      if (index === destination) return state

      // Переиспользуем ключи на затронутом отрезке. Серия перемещений не удлиняет их.
      const keys = sorted.map((element) => element.z)
      if (new Set(keys).size !== keys.length) {
        let last: string | null = null
        sorted.forEach((_, position) => {
          last = nextZKeyFrom(last)
          keys[position] = last
        })
      }
      const [sticky] = sorted.splice(index, 1)
      sorted.splice(destination, 0, sticky)
      const updatedAt = Date.now()
      return {
        elements: sorted.map((element, position) =>
          element.z === keys[position] ? element : { ...element, z: keys[position], updatedAt },
        ),
      }
    }),
})

export const createElementsStore = () => createStore(initializeElements)
export const ElementsContext = createContext<ReturnType<typeof createElementsStore> | null>(null)

export function useOptionalElementsStore() {
  return useContext(ElementsContext)
}

export function useElementsStore() {
  const store = useOptionalElementsStore()
  if (!store) throw new Error('BoardElements provider is missing')
  return store
}
