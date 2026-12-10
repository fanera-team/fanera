import type { AuthResponse, LoginBody, RegisterBody } from '@fanera/contracts'
import { clearAccessToken, getAccessToken, setAccessToken } from './access-token'

// Пользователь без сессии: playground и прототипы, где элементы создаются без входа.
// Идентификатор всё равно нужен — элемент доски требует createdBy.
export const ANONYMOUS_USER_ID = '00000000-0000-0000-0000-000000000000'

// ВРЕМЕННО, дублирование: id пользователя по правилам фронта (frontend.md §1) живёт в
// TanStack Query, а здесь второй источник. Причина — правило FSD: features не импортирует
// features, а createdBy нужен в features/create-shape. Целевое место — entities/user
// (user как доменная сущность): тогда состояние пользователя лежит в одном слое, и
// заглушка ANONYMOUS_USER_ID уйдёт вместе с настоящей авторизацией.
// Задача: T1-11 в backlog, подробности — frontend.md §1.
let currentUserId: string | null = null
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

export function getRefreshInFlight() {
  return refreshInFlight
}

export function getCurrentUserId(): string | null {
  return currentUserId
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
  currentUserId = null
  listeners.forEach((listener) => listener())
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
    currentUserId = result.user.id
    return result
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}
