import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authQueryKey } from '@/features/auth'
import { clearAccessToken, getAccessToken } from '@/shared/api'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { i18n } from '@/shared/lib/i18n'
import App from './App'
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
    Rect: () => <div data-testid="rect" />,
    Ellipse: () => <div data-testid="ellipse" />,
  }
})

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  )
  return queryClient
}

beforeEach(async () => {
  await router.navigate('/workspaces')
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
})

describe('Root route', () => {
  it('shows the landing to an anonymous user after checking the session', async () => {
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
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Shared boards for your team' }),
    ).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Why Fanera' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/')
  })

  it('redirects an authenticated user from the root to workspaces', async () => {
    await router.navigate('/')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/auth/refresh') return Response.json(mockAuthResponse)
        if (path === '/api/workspaces') return Response.json({ items: [] })
        throw new Error(`Unexpected request: ${path}`)
      }),
    )

    renderApp()

    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(await screen.findByRole('heading', { name: 'Workspaces' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/workspaces')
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

  it('opens the board from the boards page', async () => {
    const user = userEvent.setup()
    await router.navigate('/w/1')

    renderApp()

    await user.click(await screen.findByRole('button', { name: 'Open board' }))

    expect(router.state.location.pathname).toBe('/b/demo')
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

  it('показывает ошибку выхода и оставляет пользователя в каталоге воркспейсов', async () => {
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

    const menuTrigger = await screen.findByRole('button', { name: 'User menu' })
    menuTrigger.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }))

    expect(
      await screen.findByText('Could not end the session on the server. Check your connection.'),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/workspaces')
    expect(queryClient.getQueryData(authQueryKey)).toEqual(mockAuthResponse.user)
    expect(getAccessToken()).toBe(mockAuthResponse.accessToken)
  })
})
