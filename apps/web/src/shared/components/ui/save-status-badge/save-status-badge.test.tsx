import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { SaveStatusBadge } from './save-status-badge'

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

describe('SaveStatusBadge', () => {
  it('показывает текст состояния, переданного пропсом', () => {
    const { rerender } = render(<SaveStatusBadge state="saved" />)
    expect(screen.getByRole('status')).toHaveTextContent('Сохранено')

    rerender(<SaveStatusBadge state="saving" />)
    expect(screen.getByRole('status')).toHaveTextContent('Сохраняется')

    rerender(<SaveStatusBadge state="offline" />)
    expect(screen.getByRole('status')).toHaveTextContent('Нет связи')

    rerender(<SaveStatusBadge state="error" />)
    expect(screen.getByRole('status')).toHaveTextContent('Ошибка сохранения')
  })

  it('переводит текст при смене языка', async () => {
    render(<SaveStatusBadge state="saved" />)
    await i18n.changeLanguage('en')
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
  })
})
