import { renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { useFormatBoardUpdate } from './use-format-board-update'

afterEach(() => {
  vi.useRealTimers()
})

it.each([
  ['en', 'Updated today', 'Updated yesterday', 'Updated December 30'],
  ['ru', 'Обновлена сегодня', 'Обновлена вчера', 'Обновлена 30 декабря'],
])(
  'formats board dates in %s across the year boundary',
  async (language, today, yesterday, older) => {
    await i18n.changeLanguage(language)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 1, 12))

    const { result } = renderHook(() => useFormatBoardUpdate())
    expect(result.current(new Date(2026, 0, 1, 10).toISOString())).toBe(today)
    expect(result.current(new Date(2025, 11, 31, 10).toISOString())).toBe(yesterday)
    expect(result.current(new Date(2025, 11, 30, 10).toISOString())).toBe(older)
  },
)
