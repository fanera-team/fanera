import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCollabSocket } from './create-collab-socket'

type AuthCallback = (data: { token: string | null; protocolVersion: number }) => void

const { getAccessTokenMock, ioMock } = vi.hoisted(() => ({
  getAccessTokenMock: vi.fn(),
  ioMock: vi.fn(),
}))

vi.mock('socket.io-client', () => ({ io: ioMock }))
vi.mock('@/shared/api', () => ({ getAccessToken: getAccessTokenMock }))

const BOARD_ID = '11111111-1111-4111-8111-111111111111'

function socketOptions() {
  return ioMock.mock.calls[0]?.[1] as { auth: (callback: AuthCallback) => void }
}

beforeEach(() => {
  ioMock.mockReset()
  getAccessTokenMock.mockReset()
  getAccessTokenMock.mockReturnValue('access-token')
})

describe('createCollabSocket', () => {
  it('connects to the collab namespace with the contract options', () => {
    const socket = { id: 'socket' }
    ioMock.mockReturnValue(socket)

    const result = createCollabSocket(BOARD_ID)

    expect(ioMock).toHaveBeenCalledWith(
      `${location.origin}/collab`,
      expect.objectContaining({
        path: '/collab/socket.io',
        transports: ['websocket'],
        auth: expect.any(Function),
        query: { boardId: BOARD_ID },
        reconnectionDelay: 500,
        reconnectionDelayMax: 10_000,
        randomizationFactor: 0.5,
        autoConnect: false,
      }),
    )

    const callback = vi.fn()
    socketOptions().auth(callback)
    expect(callback).toHaveBeenCalledWith({ token: 'access-token', protocolVersion: 1 })
    expect(result).toBe(socket)
  })

  it('keeps the access token out of the url and query', () => {
    ioMock.mockReturnValue({ id: 'socket' })

    createCollabSocket(BOARD_ID)

    const [url] = ioMock.mock.calls[0] as [string, unknown]

    expect(url).not.toContain('access-token')
  })

  it('reads the current access token on every authentication attempt', () => {
    ioMock.mockReturnValue({ id: 'socket' })
    createCollabSocket(BOARD_ID)
    getAccessTokenMock.mockReturnValueOnce('first-token')
    getAccessTokenMock.mockReturnValueOnce('second-token')
    const callback = vi.fn()

    socketOptions().auth(callback)
    socketOptions().auth(callback)

    expect(getAccessTokenMock).toHaveBeenCalledTimes(2)
    expect(callback).toHaveBeenNthCalledWith(1, { token: 'first-token', protocolVersion: 1 })
    expect(callback).toHaveBeenNthCalledWith(2, { token: 'second-token', protocolVersion: 1 })
  })
})
