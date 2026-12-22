import type { Workspace } from '@fanera/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { routes } from '@/shared/config/routes'
import { i18n } from '@/shared/lib/i18n'
import { WorkspacesPage } from './WorkspacesPage'
import { currentUserQueryKey } from '@/entities/user'

const workspace = {
  id: '2841e293-0869-456f-a9f1-633f7b6218d4',
  name: 'Fanera Team',
  myRole: 'editor',
  createdAt: '2026-12-09T12:00:00Z',
} satisfies Workspace

function renderPage() {
  const queryClient = new QueryClient()
  queryClient.setQueryData(currentUserQueryKey, mockAuthResponse.user)

  const router = createMemoryRouter(
    [
      { path: routes.workspaces, element: <WorkspacesPage /> },
      { path: routes.workspaceBoards, element: <div /> },
    ],
    { initialEntries: [routes.workspaces] },
  )

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  return { queryClient, router }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('WorkspacesPage', () => {
  it('shows loading while the request is pending', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    )

    renderPage()

    expect(screen.getByRole('status', { name: 'Loading workspaces' })).toBeVisible()
    expect(screen.queryByText('No workspaces yet')).not.toBeInTheDocument()
  })

  it('shows the empty state after a successful response with no workspaces', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ items: [] })))

    renderPage()

    expect(await screen.findByRole('heading', { name: 'No workspaces yet' })).toBeVisible()
    expect(screen.queryByRole('status', { name: 'Loading workspaces' })).not.toBeInTheDocument()
  })

  it('shows an error and loads the list when the user retries', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ items: [workspace] }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load workspaces')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('button', { name: /Fanera Team/ })).toBeVisible()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows an error when the response does not match the workspace contract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(Response.json({ items: [{ ...workspace, myRole: 'admin' }] })),
    )

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load workspaces')
    expect(screen.queryByRole('button', { name: /Fanera Team/ })).not.toBeInTheDocument()
  })

  it('renders the workspace role and opens its board list when selected', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ items: [workspace] })))
    const user = userEvent.setup()
    const { router } = renderPage()

    const row = await screen.findByRole('button', { name: /Fanera Team/ })
    expect(row).toHaveTextContent('Editor')
    await user.click(row)

    await waitFor(() => expect(router.state.location.pathname).toBe(`/w/${workspace.id}`))
  })

  it('does not show the previous account workspaces while loading for a different account', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [workspace] }))
      .mockImplementationOnce(() => new Promise<Response>(() => {}))
    vi.stubGlobal('fetch', fetchMock)
    const { queryClient } = renderPage()

    expect(await screen.findByRole('button', { name: /Fanera Team/ })).toBeVisible()
    await act(async () => {
      queryClient.setQueryData(currentUserQueryKey, {
        ...mockAuthResponse.user,
        id: 'e1b9925b-00d8-4efb-80b7-bb7fe23f135a',
      })
    })

    expect(await screen.findByRole('status', { name: 'Loading workspaces' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Fanera Team/ })).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
