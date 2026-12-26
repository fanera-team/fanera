import { getAccessSession, getAccessToken } from './access-token'
import { ApiError, throwApiError } from './api-error'
import {
  getRefreshInFlight,
  getSessionRevision,
  notifySessionExpired,
  refreshSession,
} from './auth'

async function requestOnce(path: string, init: RequestInit, token: string | null) {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(`/api${path}`, { ...init, headers })
}

async function notifyIfTokenIsStillExpired(sentToken: string | null, revision: number) {
  const activeRefresh = getRefreshInFlight()
  if (activeRefresh) await activeRefresh.catch(() => null)
  if (
    revision === getSessionRevision() &&
    sentToken &&
    !getRefreshInFlight() &&
    getAccessToken() === sentToken
  ) {
    notifySessionExpired()
  }
}

export async function apiRequest(path: string, init: RequestInit = {}) {
  const revision = getSessionRevision()
  const sentSession = getAccessSession()
  const response = await requestOnce(path, init, sentSession?.token ?? null)
  if (response.status !== 401 || path === '/auth/refresh') {
    if (!response.ok) return throwApiError(response)
    return response
  }

  if (!sentSession || revision !== getSessionRevision()) return throwApiError(response)

  const activeRefresh = getRefreshInFlight()
  try {
    if (activeRefresh) await activeRefresh
    if (revision !== getSessionRevision()) return throwApiError(response)

    if (!activeRefresh && getAccessToken() === sentSession.token) {
      await refreshSession()
    }
    const retrySession = getAccessSession()
    if (revision !== getSessionRevision() || retrySession?.userId !== sentSession.userId) {
      return throwApiError(response)
    }

    if (retrySession.token === sentSession.token) {
      await notifyIfTokenIsStillExpired(sentSession.token, revision)
      return throwApiError(response)
    }

    const retried = await requestOnce(path, init, retrySession.token)
    if (retried.status === 401) await notifyIfTokenIsStillExpired(retrySession.token, revision)
    if (!retried.ok) return throwApiError(retried)
    return retried
  } catch (error) {
    if (error instanceof ApiError) throw error
    return throwApiError(response)
  }
}
