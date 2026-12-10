import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { ComponentsShowcase } from './components-showcase'

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

describe('ComponentsShowcase', () => {
  it('показывает кнопки, поле и переключатели', async () => {
    const user = userEvent.setup()
    render(<ComponentsShowcase />)

    expect(screen.getByRole('button', { name: 'Создать доску' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Описание доски')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Выбрать все доски' }))
    expect(screen.getByRole('checkbox', { name: 'Выбрать все доски' })).toBeChecked()

    await user.click(screen.getByRole('switch', { name: 'Показывать сетку' }))
    expect(screen.getByRole('switch', { name: 'Показывать сетку' })).toBeChecked()
  })
})
