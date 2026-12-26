import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, getAccessToken, setAccessToken } from './access-token'
import { ApiError } from './api-error'
import { getCurrentUserId, login, logout, subscribeToSessionExpiry } from './auth'
import { apiRequest } from './client'
import { mockAuthResponse, mockOtherAuthResponse } from './test-fixtures'

beforeEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  clearAccessToken()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  clearAccessToken()
  localStorage.clear()
  sessionStorage.clear()
})

describe('apiRequest', () => {
  it('shares a refresh request across concurrent 401 responses', async () => {
    setAccessToken('old', mockAuthResponse.user.id)
    let finishRefresh!: (response: Response) => void
    const pendingRefresh = new Promise<Response>((resolve) => {
      finishRefresh = resolve
    })
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url) === '/api/auth/refresh') return pendingRefresh
      if (new Headers(init?.headers).get('Authorization') === 'Bearer new')
        return new Response('{}')
      return new Response('', { status: 401 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const a = apiRequest('/boards')
    const b = apiRequest('/boards')
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    finishRefresh(
      new Response(JSON.stringify({ ...mockAuthResponse, accessToken: 'new' }), { status: 200 }),
    )
    await Promise.all([a, b])
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(getCurrentUserId()).toBe(mockAuthResponse.user.id)
    expect(localStorage.length + sessionStorage.length).toBe(0)
  })

  it('discards concurrent board reads and writes when refresh returns another account', async () => {
    setAccessToken('old', mockAuthResponse.user.id)
    let finishRefresh!: (response: Response) => void
    const pendingRefresh = new Promise<Response>((resolve) => {
      finishRefresh = resolve
    })
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/auth/refresh') return pendingRefresh
      if (new Headers(init?.headers).get('Authorization') === 'Bearer old') {
        return new Response(null, { status: 401 })
      }
      return Response.json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    const onExpired = vi.fn()
    const unsubscribe = subscribeToSessionExpiry(onExpired)

    try {
      const requests = Promise.allSettled([
        apiRequest('/workspaces/test/boards', { method: 'GET' }),
        apiRequest('/workspaces/test/boards', { method: 'POST' }),
        apiRequest('/boards/test', { method: 'PATCH' }),
      ])
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4))
      finishRefresh(Response.json(mockOtherAuthResponse))

      for (const result of await requests) {
        expect(result).toMatchObject({ status: 'rejected', reason: { status: 401 } })
      }
      expect(fetchMock.mock.calls.map(([path, init]) => [path, init?.method])).toEqual([
        ['/api/workspaces/test/boards', 'GET'],
        ['/api/workspaces/test/boards', 'POST'],
        ['/api/boards/test', 'PATCH'],
        ['/api/auth/refresh', 'POST'],
      ])
      expect(getAccessToken()).toBeNull()
      expect(getCurrentUserId()).toBeNull()
      expect(onExpired).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
  })

  it('does not clear a newer token when a retry gets a late 401', async () => {
    setAccessToken('old', mockAuthResponse.user.id)
    let resolveFirstRefresh!: (response: Response) => void
    let resolveSecondRefresh!: (response: Response) => void
    let resolveLate401!: (response: Response) => void
    const firstRefresh = new Promise<Response>((resolve) => {
      resolveFirstRefresh = resolve
    })
    const secondRefresh = new Promise<Response>((resolve) => {
      resolveSecondRefresh = resolve
    })
    const late401 = new Promise<Response>((resolve) => {
      resolveLate401 = resolve
    })
    let refreshCount = 0
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url) === '/api/auth/refresh') {
        refreshCount += 1
        return refreshCount === 1 ? firstRefresh : secondRefresh
      }
      const token = new Headers(init?.headers).get('Authorization')
      if (String(url) === '/api/resource' && token === 'Bearer old')
        return new Response('', { status: 401 })
      if (String(url) === '/api/resource' && token === 'Bearer new') return late401
      if (String(url) === '/api/other' && token === 'Bearer new')
        return new Response('', { status: 401 })
      return new Response('{}', { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const onExpired = vi.fn()
    const unsubscribe = subscribeToSessionExpiry(onExpired)

    const resourceRequest = apiRequest('/resource')
    await vi.waitFor(() => expect(refreshCount).toBe(1))
    resolveFirstRefresh(
      new Response(JSON.stringify({ ...mockAuthResponse, accessToken: 'new' }), { status: 200 }),
    )
    await vi.waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url]) => url === '/api/resource' && fetchMock.mock.calls.length >= 3,
        ),
      ).toBe(true),
    )

    const otherRequest = apiRequest('/other')
    await vi.waitFor(() => expect(refreshCount).toBe(2))
    resolveSecondRefresh(
      new Response(JSON.stringify({ ...mockAuthResponse, accessToken: 'newer' }), { status: 200 }),
    )
    await expect(otherRequest).resolves.toBeInstanceOf(Response)
    resolveLate401(new Response('', { status: 401 }))

    await expect(resourceRequest).rejects.toMatchObject({ status: 401 })
    expect(getAccessToken()).toBe('newer')
    expect(onExpired).not.toHaveBeenCalled()
    unsubscribe()
  })

  it('does not trigger a second refresh when a shared refresh is rejected with 401', async () => {
    setAccessToken('old', mockAuthResponse.user.id)
    let refreshCalls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
        if (url.endsWith('/auth/refresh')) {
          refreshCalls += 1
          return new Response('', { status: 401 })
        }
        return new Response('', { status: 401 })
      }),
    )

    const results = await Promise.allSettled([apiRequest('/boards'), apiRequest('/boards')])
    expect(results.map(({ status }) => status)).toEqual(['rejected', 'rejected'])
    expect(refreshCalls).toBe(1)
    expect(getAccessToken()).toBeNull()
  })

  it('does not refresh or replay a request sent without an account', async () => {
    const fetchMock = vi.fn(async (path: string) =>
      path === '/api/auth/refresh'
        ? Response.json(mockOtherAuthResponse)
        : new Response(null, { status: 401 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiRequest('/boards', { method: 'POST' })).rejects.toMatchObject({ status: 401 })

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/boards',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(getAccessToken()).toBeNull()
  })

  it.each(['network error', '503'])('rejects with ApiError after a refresh %s', async (failure) => {
    setAccessToken('old', mockAuthResponse.user.id)
    let finishRefresh!: (response: Response) => void
    let rejectRefresh!: (reason: unknown) => void
    const pendingRefresh = new Promise<Response>((resolve, reject) => {
      finishRefresh = resolve
      rejectRefresh = reject
    })

    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url) === '/api/auth/refresh') return pendingRefresh
      return new Response('', { status: 401 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const onExpired = vi.fn()
    const unsubscribe = subscribeToSessionExpiry(onExpired)

    const first = apiRequest('/boards')
    const second = apiRequest('/boards')

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    if (failure === '503') finishRefresh(new Response(null, { status: 503 }))
    else rejectRefresh(new TypeError('Network error'))

    await expect(first).rejects.toBeInstanceOf(ApiError)
    await expect(first).rejects.toMatchObject({ status: 401 })
    await expect(second).rejects.toBeInstanceOf(ApiError)
    await expect(second).rejects.toMatchObject({ status: 401 })
    expect(onExpired).not.toHaveBeenCalled()
    expect(getAccessToken()).toBe('old')

    unsubscribe()
  })

  it.each([false, true])(
    'discards a stale 401 after logout (new login: %s)',
    async (signInAgain) => {
      setAccessToken('previous-session', mockAuthResponse.user.id)
      let finishRequest!: (response: Response) => void
      const pendingRequest = new Promise<Response>((resolve) => {
        finishRequest = resolve
      })
      const fetchMock = vi.fn(async (path: string) => {
        if (path === '/api/auth/logout') return new Response(null, { status: 204 })
        if (path === '/api/auth/login') return Response.json(mockAuthResponse)
        return pendingRequest
      })
      vi.stubGlobal('fetch', fetchMock)

      const result = apiRequest('/boards')
      await logout()
      if (signInAgain) await login({ email: 'new@example.com', password: 'test-password' })
      finishRequest(new Response(null, { status: 401 }))

      await expect(result).rejects.toMatchObject({ status: 401 })
      expect(fetchMock.mock.calls.filter(([path]) => path === '/api/boards')).toHaveLength(1)
      expect(fetchMock.mock.calls.some(([path]) => path === '/api/auth/refresh')).toBe(false)
      expect(getAccessToken()).toBe(signInAgain ? mockAuthResponse.accessToken : null)
    },
  )
})
