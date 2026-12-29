import type { Workspace } from '@fanera/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '@/shared/config/routes'
import { i18n } from '@/shared/lib/i18n'
import { Sidebar, type SidebarProps } from './sidebar'

const team = {
  id: '2841e293-0869-456f-a9f1-633f7b6218d4',
  name: 'Fanera Team',
  myRole: 'owner',
  createdAt: '2026-12-09T12:00:00Z',
} satisfies Workspace

function stubWorkspacesResponse() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path === '/api/workspaces') return Response.json({ items: [team] })
      throw new Error(`Unexpected request: ${path}`)
    }),
  )
}

function renderSidebar(props: Partial<SidebarProps> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const element = (
    <Sidebar
      open
      pinned={false}
      onClose={vi.fn()}
      onPinnedChange={vi.fn()}
      userId="user"
      {...props}
    />
  )
  const router = createMemoryRouter(
    [
      { path: routes.root, element },
      { path: routes.workspaceBoards, element },
      { path: routes.board, element },
    ],
    { initialEntries: [`/w/${team.id}`] },
  )

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  return router
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Sidebar', () => {
  it('показывает пространство и навигацию и вызывает действия закрепления и закрытия', async () => {
    stubWorkspacesResponse()
    const user = userEvent.setup()
    const onClose = vi.fn()
    const onPinnedChange = vi.fn()
    renderSidebar({ onClose, onPinnedChange })

    expect(await screen.findByRole('button', { name: team.name })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All boards' })).toHaveAttribute(
      'href',
      `/w/${team.id}`,
    )
    expect(screen.getByRole('link', { name: 'All boards' })).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('button', { name: 'Pin sidebar' }))
    expect(onPinnedChange).toHaveBeenCalledWith(true)
    await user.click(screen.getByRole('button', { name: 'Close sidebar' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('скрывает панель в закрытом состоянии', () => {
    stubWorkspacesResponse()
    renderSidebar({ open: false })

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })
})
