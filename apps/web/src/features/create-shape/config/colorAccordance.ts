import type { StickyColor } from '@/shared/components/ui'

export const COLOR_ACCORDANCE = {
  yellow: '#ffe99e',
  pink: '#f8dde3',
  green: '#dfebdd',
  blue: '#e2eaf2',
} as const satisfies Record<StickyColor, string>
