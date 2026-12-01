import {
  authResponseSchema,
  type AuthResponse,
  type LoginBody,
  type RegisterBody,
} from '@fanera/contracts'
import { clearAccessToken, getAccessToken, setAccessToken } from './access-token'
import { throwApiError } from './api-error'

let refreshInFlight: Promise<AuthResponse | null> | null = null
let pendingLogouts = 0
let sessionRevision = 0
const listeners = new Set<() => void>()

export function getRefreshInFlight() {
  return refreshInFlight
}

export function getSessionRevision() {
  return sessionRevision
}

export function subscribeToSessionExpiry(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function notifySessionExpired() {
  sessionRevision += 1
  clearAccessToken()
  listeners.forEach((listener) => listener())
}

async function authenticate(action: 'login' | 'register', body: LoginBody | RegisterBody) {
  const response = await fetch(`/api/auth/${action}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) return throwApiError(response)
  const result = authResponseSchema.parse(await response.json())
  sessionRevision += 1
  setAccessToken(result.accessToken)
  return result
}

export function login(body: LoginBody) {
  return authenticate('login', body)
}

export function register(body: RegisterBody) {
  return authenticate('register', body)
}

export async function logout(options?: { all?: boolean }): Promise<void> {
  sessionRevision += 1
  pendingLogouts += 1
  const token = getAccessToken()
  try {
    const response = await fetch(options?.all ? '/api/auth/logout?all=true' : '/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    if (!response.ok) await throwApiError(response)
  } finally {
    pendingLogouts -= 1
    notifySessionExpired()
  }
}

export function refreshSession(): Promise<AuthResponse | null> {
  if (pendingLogouts > 0) return Promise.resolve(null)
  if (refreshInFlight) return refreshInFlight

  // A refresh started for an old session must not restore it after logout or login.
  const revision = sessionRevision
  refreshInFlight = (async () => {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
    if (revision !== sessionRevision || pendingLogouts > 0) return null
    if (response.status === 401) {
      notifySessionExpired()
      return null
    }
    if (!response.ok) throw new Error(`Refresh failed: ${response.status}`)
    const result = authResponseSchema.parse(await response.json())
    if (revision !== sessionRevision || pendingLogouts > 0) return null
    setAccessToken(result.accessToken)
    return result
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}
