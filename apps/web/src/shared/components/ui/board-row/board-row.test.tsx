import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { BoardRow } from './board-row'

type BoardRowBase = {
  title: string
  meta: string
  people: string
}

let BASE: BoardRowBase
let ALTERNATE: BoardRowBase

beforeAll(async () => {
  await i18n.changeLanguage('ru')
  BASE = {
    title: i18n.t('stories.boardRow.baseTitle', { ns: 'ui' }),
    meta: i18n.t('stories.boardRow.baseMeta', { ns: 'ui' }),
    people: i18n.t('stories.boardRow.basePeople', { ns: 'ui' }),
  }
  ALTERNATE = {
    title: i18n.t('stories.boardRow.alternateTitle', { ns: 'ui' }),
    meta: i18n.t('stories.boardRow.alternateMeta', { ns: 'ui' }),
    people: i18n.t('stories.boardRow.alternatePeople', { ns: 'ui' }),
  }
})

describe('BoardRow', () => {
  it('показывает доску и открывает её по клику', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()

    render(<BoardRow {...BASE} onOpen={onOpen} />)

    const row = screen.getByRole('button', { name: new RegExp(BASE.title) })
    expect(row).toHaveTextContent(BASE.meta)
    expect(row).toHaveTextContent(BASE.people)

    await user.click(row)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('открывает доску с клавиатуры', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()

    render(<BoardRow {...BASE} onOpen={onOpen} />)

    const row = screen.getByRole('button', { name: new RegExp(BASE.title) })
    row.focus()

    expect(row).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('показывает альтернативные данные доски', () => {
    render(<BoardRow {...ALTERNATE} onOpen={vi.fn()} />)

    const row = screen.getByRole('button', { name: new RegExp(ALTERNATE.title) })
    expect(row).toHaveTextContent(ALTERNATE.meta)
    expect(row).toHaveTextContent(ALTERNATE.people)
  })

  it('показывает переданное превью', () => {
    render(<BoardRow {...BASE} preview={<span data-testid="board-preview" />} onOpen={vi.fn()} />)

    expect(screen.getByTestId('board-preview')).toBeInTheDocument()
  })

  it('показывает владельца и открывает доску с клавиатуры в каталоге', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    const { title, meta } = BASE

    render(<BoardRow variant="catalog" title={title} meta={meta} owner="Fanera" onOpen={onOpen} />)

    const row = screen.getByRole('button', { name: new RegExp(title) })
    expect(row).toHaveTextContent(meta)
    expect(row).toHaveTextContent('Fanera')
    await user.tab()
    expect(row).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('не выводит блок участников без данных', () => {
    render(<BoardRow title={BASE.title} meta={BASE.meta} onOpen={vi.fn()} />)

    expect(screen.getByRole('button', { name: new RegExp(BASE.title) })).not.toHaveTextContent(
      BASE.people,
    )
  })
})
