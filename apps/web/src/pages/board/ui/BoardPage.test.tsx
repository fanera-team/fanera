import { MemoryRouter, Routes, Route } from 'react-router'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, test, vi } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { BoardPage } from './BoardPage'

vi.mock('react-konva', async () => {
  const { forwardRef } = await import('react')

  return {
    Stage: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="stage">{children}</div>
    ),
    Layer: forwardRef<HTMLDivElement, { children?: React.ReactNode }>(({ children }, ref) => (
      <div ref={ref} data-testid="layer">
        {children}
      </div>
    )),
    Shape: () => null,
    Rect: () => <div data-testid="rect" />,
    Ellipse: () => <div data-testid="ellipse" />,
  }
})

vi.mock('@/shared/lib/hooks', () => ({
  useResizeObserver: () => ({ width: 800, height: 600 }),
}))

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

describe('BoardPage', () => {
  test('показывает доску без кнопки нагрузочного сценария', () => {
    render(
      <MemoryRouter initialEntries={['/b/demo']}>
        <Routes>
          <Route path="/b/:boardId" element={<BoardPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByTestId('stage')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /5000/ })).not.toBeInTheDocument()
  })
})
