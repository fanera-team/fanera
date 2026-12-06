import { authResponseSchema, type LoginBody, type RegisterBody } from '@fanera/contracts'
import { throwApiError } from './api-error'

function requestAuth(path: string, init?: RequestInit) {
  return fetch(`/api/auth${path}`, { ...init, method: 'POST', credentials: 'include' })
}

export async function parseAuthResponse(response: Response) {
  return authResponseSchema.parse(await response.json())
}

export async function requestCredentials(
  action: 'login' | 'register',
  body: LoginBody | RegisterBody,
) {
  const response = await requestAuth(`/${action}`, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) return throwApiError(response)
  return parseAuthResponse(response)
}

export async function requestLogout(token: string | null, all?: boolean) {
  const response = await requestAuth(all ? '/logout?all=true' : '/logout', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })
  if (!response.ok) await throwApiError(response)
}

export function requestRefresh() {
  return requestAuth('/refresh')
}
