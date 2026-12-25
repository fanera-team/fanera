import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCollabSocket } from './create-collab-socket'

const { getAccessTokenMock, ioMock } = vi.hoisted(() => ({
  getAccessTokenMock: vi.fn(),
  ioMock: vi.fn(),
}))

vi.mock('socket.io-client', () => ({ io: ioMock }))
vi.mock('@/shared/api', () => ({ getAccessToken: getAccessTokenMock }))

const BOARD_ID = '11111111-1111-4111-8111-111111111111'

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
        auth: { token: 'access-token', protocolVersion: 1 },
        query: { boardId: BOARD_ID },
        reconnectionDelay: 500,
        reconnectionDelayMax: 10_000,
        randomizationFactor: 0.5,
      }),
    )
    expect(result).toBe(socket)
  })

  it('keeps the access token out of the url and query', () => {
    ioMock.mockReturnValue({ id: 'socket' })

    createCollabSocket(BOARD_ID)

    const [url] = ioMock.mock.calls[0] as [string, unknown]

    expect(url).not.toContain('access-token')
  })

  it('takes the current access token for every new socket', () => {
    ioMock.mockReturnValue({ id: 'socket' })
    getAccessTokenMock.mockReturnValueOnce('first-token')
    getAccessTokenMock.mockReturnValueOnce('second-token')

    createCollabSocket(BOARD_ID)
    createCollabSocket(BOARD_ID)

    expect(getAccessTokenMock).toHaveBeenCalledTimes(2)
    expect(ioMock).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({ auth: { token: 'first-token', protocolVersion: 1 } }),
    )
    expect(ioMock).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.objectContaining({ auth: { token: 'second-token', protocolVersion: 1 } }),
    )
  })
})
