import { authResponseSchema, type AuthResponse } from '@fanera/contracts'
import { clearAccessToken, setAccessToken } from './access-token'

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

let refreshInFlight: Promise<AuthResponse | null> | null = null
const listeners = new Set<() => void>()

export function getRefreshInFlight() {
  return refreshInFlight
}

export function getCurrentUserId(): string | null {
  return currentUserId
}

export function subscribeToSessionExpiry(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function notifySessionExpired() {
  clearAccessToken()
  currentUserId = null
  listeners.forEach((listener) => listener())
}

export function refreshSession(): Promise<AuthResponse | null> {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
    if (response.status === 401) {
      notifySessionExpired()
      return null
    }
    if (!response.ok) throw new Error(`Refresh failed: ${response.status}`)
    const result = authResponseSchema.parse(await response.json())
    setAccessToken(result.accessToken)
    currentUserId = result.user.id
    return result
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}
