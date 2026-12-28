import type { BoardSummary, Workspace } from '@fanera/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authQueryKey } from '@/features/auth'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { routes } from '@/shared/config/routes'
import { i18n } from '@/shared/lib/i18n'
import { BoardsPage } from './BoardsPage'

const workspace = {
  id: '2841e293-0869-456f-a9f1-633f7b6218d4',
  name: 'Fanera Team',
  myRole: 'editor',
  createdAt: '2026-12-09T12:00:00Z',
} satisfies Workspace

const board = {
  id: '2d6d7df4-bedf-4f4a-9a9b-5066672e6e90',
  title: 'Release plan',
  owner: mockAuthResponse.user,
  myRole: 'owner',
  updatedAt: '2026-12-09T12:00:00Z',
} satisfies BoardSummary

const boardsUrl = `/api/workspaces/${workspace.id}/boards`

function mockBoardList(
  respond: (url: string) => Response | Promise<Response>,
  myRole: Workspace['myRole'] = workspace.myRole,
) {
  const fetchBoards = vi.fn(respond)
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/workspaces') return Response.json({ items: [{ ...workspace, myRole }] })
    if (url === boardsUrl || url.startsWith(`${boardsUrl}?`)) return fetchBoards(url)
    throw new Error(`Unexpected request: ${url}`)
  })
  return fetchBoards
}

function renderBoardsPage() {
  const queryClient = new QueryClient()
  queryClient.setQueryData(authQueryKey, mockAuthResponse.user)
  const router = createMemoryRouter(
    [
      { path: routes.workspaceBoards, element: <BoardsPage /> },
      { path: routes.board, element: <div data-testid="board-page" /> },
    ],
    { initialEntries: [`/w/${workspace.id}`] },
  )

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  return { router, queryClient }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BoardsPage', () => {
  it.each(['owner', 'editor', 'viewer'] as const)(
    'uses the workspace role %s to decide whether to offer board creation',
    async (role) => {
      mockBoardList(() => Response.json({ items: [board], nextCursor: null }), role)
      renderBoardsPage()

      expect(await screen.findByText(workspace.name)).toBeVisible()
      expect(await screen.findByRole('button', { name: /^Release plan/ })).toBeVisible()
      const trigger = screen.queryByRole('button', { name: 'Create board' })
      if (role === 'viewer') expect(trigger).not.toBeInTheDocument()
      else expect(trigger).toBeVisible()
    },
  )

  it.each(['owner', 'editor', 'viewer'] as const)(
    'uses the board role %s to decide whether to offer renaming',
    async (role) => {
      const workspaceRole = role === 'viewer' ? 'owner' : 'viewer'
      mockBoardList(
        () => Response.json({ items: [{ ...board, myRole: role }], nextCursor: null }),
        workspaceRole,
      )
      renderBoardsPage()

      expect(await screen.findByRole('button', { name: /^Release plan/ })).toBeVisible()
      const menu = screen.queryByRole('button', { name: 'Actions for Release plan' })
      if (role === 'viewer') expect(menu).not.toBeInTheDocument()
      else expect(menu).toBeVisible()
    },
  )

  it('opens the selected board from a directly opened workspace', async () => {
    const fetchBoards = mockBoardList(() => Response.json({ items: [board], nextCursor: null }))
    const user = userEvent.setup()
    const { router } = renderBoardsPage()

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeVisible()
    expect(await screen.findByText(/All boards in the “Fanera Team” workspace/)).toBeVisible()
    const breadcrumb = screen.getByRole('navigation', { name: 'Board catalog navigation' })
    expect(within(breadcrumb).getByRole('link', { name: 'Workspaces' })).toHaveAttribute(
      'href',
      '/workspaces',
    )
    expect(within(breadcrumb).getByText(workspace.name)).toHaveAttribute('aria-current', 'page')

    const row = await screen.findByRole('button', { name: /^Release plan/ })
    expect(within(row).getByText('Owner')).toBeVisible()
    expect(within(row).getByText(mockAuthResponse.user.name)).toBeVisible()
    expect(within(row).getByText(/^Updated /)).toHaveAttribute('datetime', board.updatedAt)
    await user.click(row)

    expect(router.state.location.pathname).toBe(`/b/${board.id}`)
    expect(fetchBoards).toHaveBeenCalledExactlyOnceWith(boardsUrl)
  })

  it('shows loading while the request is pending', () => {
    mockBoardList(() => new Promise<Response>(() => {}))
    renderBoardsPage()

    expect(screen.getByRole('status', { name: 'Loading boards' })).toBeVisible()
  })

  it('shows the empty catalog after a successful response with no boards', async () => {
    mockBoardList(() => Response.json({ items: [], nextCursor: null }))
    renderBoardsPage()

    expect(await screen.findByText('There are no boards in this workspace yet')).toBeVisible()
  })

  it('uses the server cursor and keeps the first page visible', async () => {
    const cursor = 'cursor+with/slash='
    const nextBoard = { ...board, id: workspace.id, title: 'Workshop' }
    const fetchBoards = mockBoardList((url) =>
      url === boardsUrl
        ? Response.json({ items: [board], nextCursor: cursor })
        : Response.json({ items: [nextBoard], nextCursor: null }),
    )
    const user = userEvent.setup()
    renderBoardsPage()

    await user.click(await screen.findByRole('button', { name: 'Load more' }))

    expect(fetchBoards).toHaveBeenNthCalledWith(2, `${boardsUrl}?cursor=cursor%2Bwith%2Fslash%3D`)
    expect(await screen.findByRole('button', { name: /^Workshop/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /^Release plan/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('keeps the first page on a pagination error and retries the same cursor', async () => {
    const cursor = 'next-page'
    const nextBoard = { ...board, id: workspace.id, title: 'Workshop' }
    const fetchBoards = mockBoardList(() => Response.json({ items: [nextBoard], nextCursor: null }))
    fetchBoards
      .mockImplementationOnce(() => Response.json({ items: [board], nextCursor: cursor }))
      .mockImplementationOnce(() => new Response(null, { status: 503 }))
    const user = userEvent.setup()
    renderBoardsPage()

    await user.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the next page of boards',
    )
    expect(screen.getByRole('button', { name: /^Release plan/ })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('button', { name: /^Workshop/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /^Release plan/ })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(fetchBoards.mock.calls).toEqual([
      [boardsUrl],
      [`${boardsUrl}?cursor=${cursor}`],
      [`${boardsUrl}?cursor=${cursor}`],
    ])
  })

  it('shows a single message for missing workspace or access', async () => {
    mockBoardList(() => new Response(null, { status: 404 }))
    renderBoardsPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not found, or you do not have access.',
    )
  })

  it('allows the user to retry after an invalid list response', async () => {
    const fetchBoards = mockBoardList(() => Response.json({ items: [board], nextCursor: null }))
    fetchBoards.mockImplementationOnce(() => Response.json({ items: [board] }))
    const user = userEvent.setup()
    renderBoardsPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load boards')
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('button', { name: /^Release plan/ })).toBeVisible()
    expect(fetchBoards).toHaveBeenCalledTimes(2)
  })

  it('retries the workspace request independently and restores the create action', async () => {
    const fetchWorkspaces = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ items: [workspace] }))
    const fetchBoards = vi.fn(() => Response.json({ items: [board], nextCursor: null }))
    vi.stubGlobal('fetch', (url: string) => {
      if (url === '/api/workspaces') return fetchWorkspaces()
      if (url === boardsUrl) return fetchBoards()
      throw new Error(`Unexpected request: ${url}`)
    })
    const user = userEvent.setup()
    renderBoardsPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load workspaces')
    expect(await screen.findByRole('button', { name: /^Release plan/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Create board' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry loading workspaces' }))

    expect(await screen.findByRole('button', { name: 'Create board' })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(fetchWorkspaces).toHaveBeenCalledTimes(2)
    expect(fetchBoards).toHaveBeenCalledTimes(1)
  })

  it.each(['HTTP 503', 'a timeout'])('keeps rows and retries after %s', async (failure) => {
    const renamed = { ...board, title: 'January release' }
    let finishRefresh: (response: Response) => void = () => undefined
    const pendingRefresh = new Promise<Response>((resolve) => {
      finishRefresh = resolve
    })
    const fetchBoards = vi
      .fn<(signal: AbortSignal | null | undefined) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ items: [board], nextCursor: null }))
      .mockReturnValueOnce(pendingRefresh)
      .mockResolvedValueOnce(Response.json({ items: [renamed], nextCursor: null }))
    const updateBoard = vi.fn(() => Response.json({ ...renamed, workspaceId: workspace.id }))
    const fetchWorkspaces = vi.fn(() => Response.json({ items: [workspace] }))
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      if (url === '/api/workspaces') return fetchWorkspaces()
      if (url === boardsUrl) return fetchBoards(init?.signal)
      if (url === `/api/boards/${board.id}` && init?.method === 'PATCH') return updateBoard()
      throw new Error(`Unexpected request: ${url}`)
    })
    const user = userEvent.setup()
    renderBoardsPage()

    await user.click(await screen.findByRole('button', { name: 'Actions for Release plan' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Rename board' }))
    const title = dialog.getByRole('textbox', { name: 'Board name' })
    await user.clear(title)
    await user.type(title, renamed.title)
    const save = dialog.getByRole('button', { name: 'Save' })

    const timers = vi.spyOn(globalThis, 'setTimeout')
    try {
      await user.click(save)
      await waitFor(() => expect(fetchBoards).toHaveBeenCalledTimes(2))
      expect(screen.getByRole('dialog', { name: 'Rename board' })).toBeVisible()
      expect(save).toBeDisabled()

      if (failure === 'a timeout') {
        const expireRequest = timers.mock.calls.find(([, delay]) => delay === 15_000)?.[0]
        if (typeof expireRequest !== 'function') throw new Error('Board list timeout was not set')
        await act(async () => {
          expireRequest()
        })
        expect(fetchBoards.mock.calls[1]?.[0]?.aborted).toBe(true)
      } else {
        finishRefresh(new Response(null, { status: 503 }))
      }
    } finally {
      timers.mockRestore()
    }

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not refresh the board list')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Release plan/ })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Retry refreshing boards' }))

    expect(await screen.findByRole('button', { name: /^January release/ })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(fetchBoards).toHaveBeenCalledTimes(3)
    expect(updateBoard).toHaveBeenCalledTimes(1)
    expect(fetchWorkspaces).toHaveBeenCalledTimes(1)
  })

  it('keeps the create dialog open until the refreshed list includes the new board', async () => {
    let finishRefresh: (response: Response) => void = () => undefined
    const pendingRefresh = new Promise<Response>((resolve) => {
      finishRefresh = resolve
    })
    const created = { ...board, title: 'Architecture' }
    const fetchBoards = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [], nextCursor: null }))
      .mockReturnValueOnce(pendingRefresh)
    const createBoard = vi.fn(() =>
      Response.json({ ...created, workspaceId: workspace.id }, { status: 201 }),
    )
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      if (url === '/api/workspaces') return Response.json({ items: [workspace] })
      if (url === boardsUrl) return init?.method === 'POST' ? createBoard() : fetchBoards()
      throw new Error(`Unexpected request: ${url}`)
    })
    const user = userEvent.setup()
    renderBoardsPage()

    expect(await screen.findByText('There are no boards in this workspace yet')).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'Create board' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Create board' }))
    await user.type(dialog.getByRole('textbox', { name: 'Board name' }), created.title)
    await user.click(dialog.getByRole('button', { name: 'Create' }))

    await waitFor(() => expect(fetchBoards).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('dialog', { name: 'Create board' })).toBeVisible()
    finishRefresh(Response.json({ items: [created], nextCursor: null }))

    expect(await screen.findByRole('button', { name: /^Architecture/ })).toBeVisible()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(createBoard).toHaveBeenCalledTimes(1)
  })

  it('does not expose the cached boards of a different account', async () => {
    const fetchBoards = mockBoardList(() => new Promise<Response>(() => {}))
    fetchBoards.mockImplementationOnce(() => Response.json({ items: [board], nextCursor: null }))
    const { queryClient } = renderBoardsPage()

    expect(await screen.findByRole('button', { name: /^Release plan/ })).toBeVisible()
    await act(async () => {
      queryClient.setQueryData(authQueryKey, { ...mockAuthResponse.user, id: workspace.id })
    })

    expect(await screen.findByRole('status', { name: 'Loading boards' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Release plan/ })).not.toBeInTheDocument()
  })
})
