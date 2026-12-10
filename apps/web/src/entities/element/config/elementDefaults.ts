import type { StickyColor } from '@/shared/components/ui'

export const DEFAULT_SHAPE_SIZE = {
  w: 50,
  h: 50,
} as const

// Дефолты фигуры: значения совпадают с токенами sticky-* в CSS-теме
// (--sticky-yellow и --sticky-ink).
export const DEFAULT_SHAPE_STYLE = {
  fill: '#ffe99e',
  stroke: '#292522',
} as const

// Палитра стикеров: значения совпадают с токенами sticky-* в CSS-теме.
export const STICKY_COLOR_PALETTE = {
  yellow: '#ffe99e',
  pink: '#f8dde3',
  green: '#dfebdd',
  blue: '#e2eaf2',
} as const satisfies Record<StickyColor, string>
