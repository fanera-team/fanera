import type { Element, StickyElement } from '@fanera/contracts'

export type StickyVerticalAlign = 'top' | 'middle' | 'bottom'

// Поля прототипа в Zustand. Общая схема элемента остаётся источником контрактных полей.
export interface BoardSticky extends StickyElement {
  createdAt?: number
  opacity?: number
  verticalAlign?: StickyVerticalAlign
}

export type BoardElement = Exclude<Element, StickyElement> | BoardSticky
export type StickyPatch = Partial<
  Pick<BoardSticky, 'x' | 'y' | 'w' | 'h' | 'text' | 'opacity' | 'verticalAlign' | 'style'>
>
