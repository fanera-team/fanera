import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authQueryKey } from '@/features/auth'
import { clearAccessToken, getAccessToken } from '@/shared/api'
import { mockAuthResponse, mockOtherAuthResponse } from '@/shared/api/test-fixtures'
import { i18n } from '@/shared/lib/i18n'
import App from './App'
import { queryClient as appQueryClient } from './query-client'
import { router } from './router'

vi.mock('react-konva', async () => {
  const { forwardRef } = await import('react')

  return {
    Stage: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="stage">{children}</div>
    ),
    Layer: forwardRef<HTMLDivElement, { children?: React.ReactNode }>(({ children }, ref) => (
      <div ref={ref} data-testid="layer">
        {children}
      </div>
    )),
    Shape: () => null,
    Rect: () => <div data-testid="rect" />,
    Ellipse: () => <div data-testid="ellipse" />,
  }
})

function renderApp(
  queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  }),
) {
  render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  )
  return queryClient
}

beforeEach(async () => {
  await router.navigate('/')
  await i18n.changeLanguage('en')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path === '/api/auth/refresh') return Response.json(mockAuthResponse)
      if (path === '/api/workspaces') return Response.json({ items: [] })
      throw new Error(`Unexpected request: ${path}`)
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  clearAccessToken()
  appQueryClient.clear()
})

describe('Root route', () => {
  it('checks the session before redirecting an anonymous user to login', async () => {
    await router.navigate('/')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/auth/refresh') return new Response(null, { status: 401 })
        throw new Error(`Unexpected request: ${path}`)
      }),
    )

    renderApp()

    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('opens the boards of the first workspace after checking the session', async () => {
    const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
    const workspace = {
      id: workspaceId,
      name: 'Fanera Team',
      myRole: 'owner',
      createdAt: '2026-12-09T12:00:00Z',
    }
    await router.navigate('/')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/auth/refresh') return Response.json(mockAuthResponse)
        if (path === '/api/workspaces') return Response.json({ items: [workspace] })
        if (path === `/api/workspaces/${workspaceId}/boards`) {
          return Response.json({ items: [], nextCursor: null })
        }
        throw new Error(`Unexpected request: ${path}`)
      }),
    )

    renderApp()

    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeVisible()
    expect(router.state.location.pathname).toBe(`/w/${workspaceId}`)
  })
})

describe('Board route', () => {
  it('redirects an anonymous user from the board to the sign-in page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 401 })),
    )
    await router.navigate('/b/demo')

    renderApp()

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('opens the board from the boards page and keeps the workspace in the sidebar', async () => {
    const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
    const boardId = '2d6d7df4-bedf-4f4a-9a9b-5066672e6e90'
    const workspace = {
      id: workspaceId,
      name: 'Fanera Team',
      myRole: 'owner',
      createdAt: '2026-12-09T12:00:00Z',
    }
    const board = {
      id: boardId,
      title: 'Release plan',
      owner: mockAuthResponse.user,
      myRole: 'owner',
      updatedAt: '2026-12-09T12:00:00Z',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/auth/refresh') return Response.json(mockAuthResponse)
        if (path === '/api/workspaces') return Response.json({ items: [workspace] })
        if (path === `/api/workspaces/${workspaceId}/boards`) {
          return Response.json({ items: [board], nextCursor: null })
        }
        if (path === `/api/boards/${boardId}`) {
          return Response.json({ ...board, workspaceId })
        }
        throw new Error(`Unexpected request: ${path}`)
      }),
    )
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const user = userEvent.setup()
    await router.navigate(`/w/${workspaceId}`)

    renderApp()

    const sidebar = await screen.findByRole('complementary')
    expect(await within(sidebar).findByRole('link', { name: 'All boards' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await user.click(await screen.findByRole('button', { name: /^Release plan/ }))

    expect(router.state.location.pathname).toBe(`/b/${boardId}`)
    expect(await within(sidebar).findByRole('button', { name: workspace.name })).toBeVisible()
    expect(within(sidebar).getByRole('link', { name: 'All boards' })).toBeVisible()
  })

  it('returns to sign-in when refreshing a board request yields another account', async () => {
    const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
    const listPath = `/api/workspaces/${workspaceId}/boards`
    const refresh = vi
      .fn()
      .mockResolvedValueOnce(Response.json(mockAuthResponse))
      .mockResolvedValueOnce(Response.json(mockOtherAuthResponse))
    const list = vi.fn(() => new Response(null, { status: 401 }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/auth/refresh') return refresh()
        if (path === '/api/workspaces') return Response.json({ items: [] })
        if (path === listPath) return list()
        throw new Error(`Unexpected request: ${path}`)
      }),
    )
    await router.navigate(`/w/${workspaceId}`)

    renderApp(appQueryClient)

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/login')
    expect(appQueryClient.getQueryData(authQueryKey)).toBeNull()
    expect(getAccessToken()).toBeNull()
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(list).toHaveBeenCalledTimes(1)
  })
})

describe('Not found route', () => {
  it.each([
    { language: 'en', heading: 'Page not found' },
    { language: 'ru', heading: 'Страница не найдена' },
  ])(
    'shows the 404 page in $language without checking the session',
    async ({ language, heading }) => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      await i18n.changeLanguage(language)
      await router.navigate('/unknown-page')

      renderApp()

      expect(await screen.findByRole('heading', { name: heading })).toBeVisible()
      expect(router.state.location.pathname).toBe('/unknown-page')
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )
})

describe('App layout', () => {
  it('сдвигает содержимое при закреплении и накладывает откреплённую панель', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const user = userEvent.setup()
    renderApp()

    const sidebar = await screen.findByRole('complementary')
    expect(sidebar).toHaveAttribute('data-pinned', 'true')
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(within(sidebar).queryByRole('button', { name: 'Home' })).not.toBeInTheDocument()
    expect(within(sidebar).queryByRole('link', { name: 'All boards' })).not.toBeInTheDocument()

    await user.click(within(sidebar).getByRole('button', { name: 'Unpin sidebar' }))
    expect(sidebar).toHaveAttribute('data-pinned', 'false')
    expect(screen.getAllByRole('button', { name: 'Close sidebar' })).toHaveLength(2)

    await user.click(within(sidebar).getByRole('button', { name: 'Pin sidebar' }))
    expect(sidebar).toHaveAttribute('data-pinned', 'true')
    expect(screen.getAllByRole('button', { name: 'Close sidebar' })).toHaveLength(1)

    await user.click(within(sidebar).getByRole('button', { name: 'Close sidebar' }))
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open sidebar' })).toBeInTheDocument()
  })

  it('открывает панель поверх содержимого на узком экране и закрывает её по подложке', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const user = userEvent.setup()
    renderApp()

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Open sidebar' }))
    expect(screen.getByRole('complementary')).toHaveAttribute('data-pinned', 'false')

    await user.click(screen.getAllByRole('button', { name: 'Close sidebar' })[0])
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('выходит через меню и скрывает оболочку на страницах входа и регистрации', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path === '/api/auth/refresh') return Response.json(mockAuthResponse)
      if (path === '/api/auth/logout') return new Response(null, { status: 204 })
      if (path === '/api/workspaces') return Response.json({ items: [] })
      throw new Error(`Unexpected request: ${path}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const queryClient = renderApp()

    await user.click(await screen.findByRole('button', { name: 'User menu' }))
    expect(await screen.findByText(mockAuthResponse.user.name)).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/auth/refresh')).toHaveLength(1)
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    )
    await waitFor(() => expect(queryClient.getQueryData(authQueryKey)).toBeNull())
    expect(getAccessToken()).toBeNull()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Sign up' }))
    expect(await screen.findByRole('heading', { name: 'Registration' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/register')
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('показывает ошибку выхода и оставляет пользователя на экране создания пространства', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/auth/refresh') return Response.json(mockAuthResponse)
        if (path === '/api/auth/logout') return new Response(null, { status: 503 })
        if (path === '/api/workspaces') return Response.json({ items: [] })
        throw new Error(`Unexpected request: ${path}`)
      }),
    )
    const user = userEvent.setup()
    const queryClient = renderApp()

    expect(await screen.findByRole('dialog', { name: 'Create space' })).toBeVisible()
    const menuTrigger = await screen.findByRole('button', { name: 'User menu' })
    menuTrigger.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }))

    expect(
      await screen.findByText('Could not end the session on the server. Check your connection.'),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/')
    expect(await screen.findByRole('textbox', { name: 'Workspace name' })).toBeVisible()
    expect(queryClient.getQueryData(authQueryKey)).toEqual(mockAuthResponse.user)
    expect(getAccessToken()).toBe(mockAuthResponse.accessToken)
  })

  it('открывает первое пространство, переключается из сайдбара и переходит в созданное', async () => {
    const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
    const designId = '7cd3db92-6f7a-4812-9ef7-238697410e56'
    const team = {
      id: workspaceId,
      name: 'Fanera Team',
      myRole: 'owner',
      createdAt: '2026-12-09T12:00:00Z',
    }
    const design = {
      id: designId,
      name: 'Design',
      myRole: 'viewer',
      createdAt: '2026-12-10T12:00:00Z',
    }
    const createdWorkspace = {
      ...team,
      id: '5a9a6f5e-3a6a-4d5d-9d3e-0d6f2c3c4b5a',
      name: 'New space',
    }
    let created = false
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/auth/refresh') return Response.json(mockAuthResponse)
      if (path === '/api/workspaces') {
        if (init?.method === 'POST') {
          created = true
          return Response.json(createdWorkspace, { status: 201 })
        }
        return Response.json({ items: created ? [createdWorkspace, team, design] : [team, design] })
      }
      if (
        path === `/api/workspaces/${workspaceId}/boards` ||
        path === `/api/workspaces/${designId}/boards` ||
        path === `/api/workspaces/${createdWorkspace.id}/boards`
      ) {
        return Response.json({ items: [], nextCursor: null })
      }
      throw new Error(`Unexpected request: ${path}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const user = userEvent.setup()
    renderApp()

    const sidebar = await screen.findByRole('complementary')
    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeVisible()
    expect(router.state.location.pathname).toBe(`/w/${workspaceId}`)
    expect(within(sidebar).getByRole('link', { name: 'All boards' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await user.click(within(sidebar).getByRole('button', { name: team.name }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByRole('menuitem', { name: team.name })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await user.click(within(menu).getByRole('menuitem', { name: design.name }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/w/${designId}`))
    expect(await within(sidebar).findByRole('button', { name: design.name })).toBeVisible()

    await user.click(within(sidebar).getByRole('button', { name: design.name }))
    await user.click(await screen.findByRole('menuitem', { name: 'Create space' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create space' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Workspace name' }), 'New space')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(router.state.location.pathname).toBe(`/w/${createdWorkspace.id}`))
    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeVisible()
    expect(
      await within(sidebar).findByRole('button', { name: createdWorkspace.name }),
    ).toBeVisible()
    expect(within(sidebar).getByRole('link', { name: 'All boards' })).toHaveAttribute(
      'href',
      `/w/${createdWorkspace.id}`,
    )
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/workspaces',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
