import type { AuthResponse, LoginBody, RegisterBody, UserPublic } from '@fanera/contracts'
import { clearAccessToken, getAccessToken, setAccessToken } from './access-token'

import {
  parseAuthResponse,
  requestCredentials,
  requestLogout,
  requestRefresh,
} from './auth-requests'

let refreshInFlight: Promise<AuthResponse | null> | null = null
let pendingLogouts = 0
let sessionRevision = 0

const listeners = new Set<() => void>()
// Подписчики получают пользователя после успешного refresh, отдельно от события завершения сессии.
const userListener = new Set<(user: UserPublic) => void>()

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

export function subscribeToUserRefresh(listener: (user: UserPublic) => void) {
  // Регистрация обработчика позволяет приложению синхронизировать кэш с новой сессией.
  userListener.add(listener)
  return () => userListener.delete(listener)
}

export function notifyUserRefresh(user: UserPublic) {
  // Передаём актуального пользователя всем подписчикам после обновления токена.
  userListener.forEach((listener) => listener(user))
}

async function authenticate(action: 'login' | 'register', body: LoginBody | RegisterBody) {
  const result = await requestCredentials(action, body)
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
    await requestLogout(token, options?.all)
  } finally {
    pendingLogouts -= 1
  }
  notifySessionExpired()
}

export function refreshSession(): Promise<AuthResponse | null> {
  if (pendingLogouts > 0) return Promise.resolve(null)
  if (refreshInFlight) return refreshInFlight

  // A refresh started for an old session must not restore it after logout or login.
  const revision = sessionRevision
  refreshInFlight = (async () => {
    const response = await requestRefresh()
    if (revision !== sessionRevision || pendingLogouts > 0) return null
    if (response.status === 401) {
      notifySessionExpired()
      return null
    }
    if (!response.ok) throw new Error(`Refresh failed: ${response.status}`)
    const result = await parseAuthResponse(response)
    if (revision !== sessionRevision || pendingLogouts > 0) return null
    setAccessToken(result.accessToken)

    // Синхронизируем данные пользователя после успешного фонового refresh.
    notifyUserRefresh(result.user)

    return result
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}
