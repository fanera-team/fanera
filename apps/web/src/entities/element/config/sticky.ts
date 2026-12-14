import type { StickyElement } from '@fanera/contracts'

// Цвета содержимого доски из «Стикер · редактор». В обеих темах бумага и чернила одинаковы.
export const STICKY_BACKGROUNDS = {
  yellow: '#ffe174',
  pink: '#f7c9d2',
  green: '#bdedcb',
  blue: '#b8ddf8',
  peach: '#ffd8b1',
  paleYellow: '#ffe99e',
} as const

export const STICKY_TEXT_COLORS = {
  graphite: '#222936',
  red: '#d92d3b',
  green: '#289c53',
  blue: '#1e71b9',
  orange: '#f49a00',
  ink: '#292522',
} as const

export const STICKY_FONT_SIZES = { S: 12, M: 16, L: 20, XL: 24 } as const
export const STICKY_LINE_HEIGHT = 1.2
// При минимальной высоте под текст остаётся 7/12 высоты — хватает на строку XL.
export const STICKY_MIN_SIZE = 56
export const STICKY_DEFAULT_SIZE = 300
export const STICKY_CORNER_RADIUS = 8
export const STICKY_TEXT_LIMIT = 10_000

export const DEFAULT_STICKY_STYLE = {
  fill: STICKY_BACKGROUNDS.yellow,
  color: STICKY_TEXT_COLORS.graphite,
  fontFamily: 'Montserrat',
  fontSize: STICKY_FONT_SIZES.M,
  fontWeight: 500,
  textAlign: 'center',
} as const satisfies StickyElement['style']

export function getStickyStyle(style: StickyElement['style']) {
  return {
    fill: style.fill ?? DEFAULT_STICKY_STYLE.fill,
    color: style.color ?? DEFAULT_STICKY_STYLE.color,
    fontFamily: style.fontFamily ?? DEFAULT_STICKY_STYLE.fontFamily,
    fontSize: style.fontSize ?? DEFAULT_STICKY_STYLE.fontSize,
    fontWeight: style.fontWeight ?? DEFAULT_STICKY_STYLE.fontWeight,
    textAlign: style.textAlign ?? DEFAULT_STICKY_STYLE.textAlign,
  }
}

export function getStickyTextBox(w: number, h: number) {
  const x = Math.min(20, w / 6)
  const y = Math.min(24, h / 6)
  return { x, y, width: w - x * 2, height: h - y - Math.min(32, h / 4) }
}
