import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, getAccessToken, setAccessToken } from './access-token'
import { ApiError } from './api-error'
import {
  getCurrentUserId,
  login,
  logout,
  refreshSession,
  register,
  subscribeToSessionExpiry,
} from './auth'
import { mockAuthResponse } from './test-fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
  clearAccessToken()
})

describe('logout', () => {
  it('сохраняет токен и не уведомляет подписчиков при ошибке выхода', async () => {
    setAccessToken(mockAuthResponse.accessToken, mockAuthResponse.user.id)
    const fetchMock = vi.fn(async () => new Response(null, { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    const listener = vi.fn()
    const unsubscribe = subscribeToSessionExpiry(listener)

    try {
      await expect(logout({ all: true })).rejects.toBeInstanceOf(ApiError)
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/auth/logout?all=true', {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${mockAuthResponse.accessToken}` },
      })
      expect(getAccessToken()).toBe(mockAuthResponse.accessToken)
      expect(listener).not.toHaveBeenCalled()
    } finally {
      unsubscribe()
    }
  })

  it('не восстанавливает токен из refresh, начатого до выхода', async () => {
    let finishRefresh!: (response: Response) => void
    const pendingRefresh = new Promise<Response>((resolve) => {
      finishRefresh = resolve
    })
    vi.stubGlobal(
      'fetch',
      vi.fn((path: string) =>
        path === '/api/auth/refresh'
          ? pendingRefresh
          : Promise.resolve(new Response(null, { status: 204 })),
      ),
    )

    const refresh = refreshSession()
    await logout()
    finishRefresh(Response.json(mockAuthResponse))

    await expect(refresh).resolves.toBeNull()
    expect(getAccessToken()).toBeNull()
  })
})

it.each(['login', 'register'] as const)(
  'binds the session to the user returned by %s',
  async (action) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(mockAuthResponse)),
    )
    const credentials = { email: 'user@example.com', password: 'test-password' }

    if (action === 'login') await login(credentials)
    else await register({ ...credentials, name: 'Test User' })

    expect(getAccessToken()).toBe(mockAuthResponse.accessToken)
    expect(getCurrentUserId()).toBe(mockAuthResponse.user.id)
  },
)
