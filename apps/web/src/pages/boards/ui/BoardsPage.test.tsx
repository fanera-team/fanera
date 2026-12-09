import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'
import { routes } from '@/shared/config/routes'
import { i18n } from '@/shared/lib/i18n'
import { BoardsPage } from './BoardsPage'

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

function renderBoardsPage() {
  const router = createMemoryRouter(
    [
      { path: routes.workspaceBoards, element: <BoardsPage /> },
      { path: routes.board, element: <div data-testid="board-page" /> },
    ],
    { initialEntries: ['/w/1'] },
  )

  render(<RouterProvider router={router} />)

  return router
}

describe('BoardsPage', () => {
  it('открывает доску по кнопке', async () => {
    const user = userEvent.setup()
    const router = renderBoardsPage()

    await user.click(screen.getByRole('button', { name: 'Открыть доску' }))

    expect(await screen.findByTestId('board-page')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/b/demo')
  })
})
