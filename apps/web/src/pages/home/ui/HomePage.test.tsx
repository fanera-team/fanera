import type { Workspace } from '@fanera/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authQueryKey } from '@/features/auth'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { routes } from '@/shared/config/routes'
import { i18n } from '@/shared/lib/i18n'
import { HomePage } from './HomePage'

const workspace = {
  id: '2841e293-0869-456f-a9f1-633f7b6218d4',
  name: 'Fanera Team',
  myRole: 'editor',
  createdAt: '2026-12-09T12:00:00Z',
} satisfies Workspace

const secondWorkspace = {
  id: '7cd3db92-6f7a-4812-9ef7-238697410e56',
  name: 'Design',
  myRole: 'viewer',
  createdAt: '2026-12-10T12:00:00Z',
} satisfies Workspace

function renderHomePage() {
  const queryClient = new QueryClient()
  queryClient.setQueryData(authQueryKey, mockAuthResponse.user)
  const router = createMemoryRouter(
    [
      { path: routes.root, element: <HomePage /> },
      { path: routes.workspaceBoards, element: <div data-testid="boards-page" /> },
    ],
    { initialEntries: [routes.root] },
  )

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  return { router }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomePage', () => {
  it('shows loading while workspaces are being fetched', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    )

    renderHomePage()

    expect(screen.getByRole('heading', { name: 'Workspaces' })).toBeVisible()
    expect(screen.getByRole('status', { name: 'Loading workspaces' })).toBeVisible()
    expect(screen.queryByText('No workspaces yet')).not.toBeInTheDocument()
  })

  it('shows an error and opens the first workspace after a retry succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ items: [workspace, secondWorkspace] }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const { router } = renderHomePage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load workspaces')
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByTestId('boards-page')).toBeVisible()
    expect(router.state.location.pathname).toBe(`/w/${workspace.id}`)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('opens the boards of the first workspace from the list', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(Response.json({ items: [workspace, secondWorkspace] })),
    )
    const { router } = renderHomePage()

    expect(await screen.findByTestId('boards-page')).toBeVisible()
    expect(router.state.location.pathname).toBe(`/w/${workspace.id}`)
  })

  it('shows the creation screen without workspaces and opens the created one', async () => {
    const createdWorkspace = { ...workspace, name: 'New space' }
    let created = false
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path !== '/api/workspaces') throw new Error(`Unexpected request: ${path}`)
      if (init?.method === 'POST') {
        created = true
        return Response.json(createdWorkspace, { status: 201 })
      }
      return Response.json({ items: created ? [createdWorkspace] : [] })
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const { router } = renderHomePage()

    const dialog = within(await screen.findByRole('dialog', { name: 'Create space' }))
    expect(dialog.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Create space' })).toBeVisible()
    await user.type(dialog.getByRole('textbox', { name: 'Workspace name' }), 'New space')
    await user.click(dialog.getByRole('button', { name: 'Create' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/w/${createdWorkspace.id}`))
    expect(await screen.findByTestId('boards-page')).toBeVisible()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/workspaces',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
