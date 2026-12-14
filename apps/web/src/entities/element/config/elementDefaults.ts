import type { StickyColor } from '@/shared/components/ui'

export const DEFAULT_SHAPE_SIZE = {
  w: 50,
  h: 50,
} as const

export const DEFAULT_SHAPE_STYLE = {
  fill: '#ffe99e',
  stroke: '#292522',
} as const

// Фигуры сохраняют исходные цвета независимо от палитры стикеров.
export const SHAPE_COLOR_PALETTE = {
  yellow: '#ffe99e',
  pink: '#f8dde3',
  green: '#dfebdd',
  blue: '#e2eaf2',
} as const satisfies Record<StickyColor, string>
