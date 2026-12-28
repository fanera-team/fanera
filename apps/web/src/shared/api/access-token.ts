interface AccessSession {
  readonly token: string
  readonly userId: string
}

let accessSession: AccessSession | null = null

export const getAccessSession = () => accessSession

export const getAccessToken = () => accessSession?.token ?? null

export const setAccessToken = (token: string, userId: string) => {
  accessSession = { token, userId }
}

export const clearAccessToken = () => {
  accessSession = null
}
