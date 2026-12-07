import { create } from 'zustand'
import type { Element } from '@fanera/contracts'

interface ElementsState {
  elements: Element[]
  addElement: (element: Element) => void
  addElements: (elements: Element[]) => void
}

export const useElementsStore = create<ElementsState>((set) => ({
  elements: [],

  addElement: (element) => set((state) => ({ elements: [...state.elements, element] })),

  addElements: (elements) => set((state) => ({ elements: [...state.elements, ...elements] })),
}))
