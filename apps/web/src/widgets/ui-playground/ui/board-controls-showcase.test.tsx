import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { BoardControlsShowcase } from './board-controls-showcase'

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

describe('BoardControlsShowcase', () => {
  it('переключает инструмент, цвет и масштаб', async () => {
    const user = userEvent.setup()
    render(<BoardControlsShowcase />)

    expect(screen.getByRole('button', { name: 'Фигура' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Стикер' }))
    expect(screen.getByRole('button', { name: 'Стикер' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('radio', { name: 'Розовый' }))
    expect(screen.getByRole('radio', { name: 'Розовый' })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Увеличить масштаб' }))
    expect(screen.getByText('125%')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Сбросить масштаб' }))
    expect(screen.getByText('100%')).toBeInTheDocument()
  })
})
