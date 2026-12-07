import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { WorkspaceRow } from './workspace-row'

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

const BASE = {
  name: 'Команда Fanera',
  meta: '3 доски · 5 участников',
  role: 'owner' as const,
  initial: 'F',
}

describe('WorkspaceRow', () => {
  it('показывает пространство и открывает его по клику', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()

    render(<WorkspaceRow {...BASE} onOpen={onOpen} />)

    const row = screen.getByRole('button', { name: /Команда Fanera/ })
    expect(row).toHaveTextContent('3 доски · 5 участников')
    expect(row).toHaveTextContent('Владелец')

    await user.click(row)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('открывает пространство с клавиатуры', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()

    render(<WorkspaceRow {...BASE} onOpen={onOpen} />)

    const row = screen.getByRole('button', { name: /Команда Fanera/ })
    row.focus()

    expect(row).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('показывает локализованную роль из переданного значения', () => {
    const { rerender } = render(<WorkspaceRow {...BASE} role="editor" onOpen={vi.fn()} />)

    expect(screen.getByRole('button', { name: /Команда Fanera/ })).toHaveTextContent('Редактор')

    rerender(<WorkspaceRow {...BASE} role="viewer" onOpen={vi.fn()} />)

    expect(screen.getByRole('button', { name: /Команда Fanera/ })).toHaveTextContent('Зритель')
  })

  it('берёт первую букву названия, если инициал не передан', () => {
    render(<WorkspaceRow name="Дизайн" role="owner" onOpen={vi.fn()} />)

    expect(screen.getByText('Д')).toBeInTheDocument()
  })
})
