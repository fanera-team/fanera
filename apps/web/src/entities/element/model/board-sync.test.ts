import { COLLAB_EVENTS } from '@fanera/contracts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { createBoardCollabProvider } from './board-sync'

const { refreshSessionMock, socketMock } = vi.hoisted(() => {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>()

  return {
    refreshSessionMock: vi.fn(),
    socketMock: {
      listeners,
      connected: true,
      io: { reconnection: vi.fn() },
      on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
        const handlers = listeners.get(event) ?? new Set<(...args: unknown[]) => void>()
        handlers.add(listener)
        listeners.set(event, handlers)
      }),
      off: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
        listeners.get(event)?.delete(listener)
      }),
      emit: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    },
  }
})

vi.mock('../api/collab/create-collab-socket', () => ({
  createCollabSocket: () => socketMock,
}))
vi.mock('@/shared/api', () => ({ refreshSession: refreshSessionMock }))

function fire(event: string, ...args: unknown[]) {
  for (const listener of socketMock.listeners.get(event) ?? []) listener(...args)
}

function unauthorizedError() {
  return Object.assign(new Error('UNAUTHORIZED'), { data: { code: 'UNAUTHORIZED' } })
}

beforeEach(() => {
  socketMock.listeners.clear()
  socketMock.emit.mockReset()
  socketMock.on.mockClear()
  socketMock.off.mockClear()
  socketMock.connect.mockClear()
  socketMock.disconnect.mockClear()
  socketMock.io.reconnection.mockReset()
  socketMock.connected = true
  refreshSessionMock.mockReset()
})

describe('sync:step1 handling', () => {
  it('reports a failed answer instead of silently ignoring it', () => {
    const onSyncStep1Failure = vi.fn()
    socketMock.emit.mockImplementation((event: unknown, _payload: unknown, ack: unknown) => {
      if (event === 'sync:step1' && typeof ack === 'function') {
        ;(ack as (response: unknown) => void)({ ok: false, code: 'INVALID_UPDATE' })
      }
    })

    const provider = createBoardCollabProvider('board-id', new Y.Doc(), {
      onSyncStep1Failure,
    })
    provider.connect()
    expect(socketMock.connect).toHaveBeenCalledTimes(1)

    fire('connect')

    expect(onSyncStep1Failure).toHaveBeenCalledWith({
      ok: false,
      code: 'INVALID_UPDATE',
    })
    provider.destroy()
  })

  it('applies a successful answer with the remote origin', () => {
    const server = new Y.Doc()
    server.getMap('elements').set('from-server', { id: 'from-server' })
    const onSyncStep1Failure = vi.fn()
    socketMock.emit.mockImplementation((event: unknown, _payload: unknown, ack: unknown) => {
      if (event === 'sync:step1' && typeof ack === 'function') {
        ;(ack as (response: unknown) => void)({
          update: Y.encodeStateAsUpdate(server),
          stateVector: Y.encodeStateVector(server),
          n: 1,
        })
      }
    })

    const doc = new Y.Doc()
    const origins: unknown[] = []
    doc.on('update', (_update, origin) => origins.push(origin))
    const provider = createBoardCollabProvider('board-id', doc, {
      onSyncStep1Failure,
    })
    provider.connect()

    fire('connect')

    expect(onSyncStep1Failure).not.toHaveBeenCalled()
    expect(origins).toEqual(['remote'])
    expect(doc.getMap('elements').get('from-server')).toEqual({ id: 'from-server' })
    provider.destroy()
  })
})

describe('outgoing doc updates', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not send an update applied with the remote origin', () => {
    const doc = new Y.Doc()
    const remote = new Y.Doc()
    remote.getMap('elements').set('from-server', { id: 'from-server' })
    const provider = createBoardCollabProvider('board-id', doc)

    fire(COLLAB_EVENTS.docUpdate, { update: Y.encodeStateAsUpdate(remote) })
    vi.advanceTimersByTime(100)

    expect(doc.getMap('elements').get('from-server')).toEqual({ id: 'from-server' })
    expect(socketMock.emit).not.toHaveBeenCalled()
    provider.destroy()
  })

  it('sends local and undo transactions as doc:update', () => {
    const doc = new Y.Doc()
    socketMock.emit.mockImplementation((event: unknown, _payload: unknown, ack: unknown) => {
      if (event === COLLAB_EVENTS.docUpdate && typeof ack === 'function') {
        ;(ack as (response: unknown) => void)({ ok: true, n: 1 })
      }
    })
    const provider = createBoardCollabProvider('board-id', doc)

    doc.transact(() => {
      doc.getMap('elements').set('local', { id: 'local' })
    }, 'local')
    vi.advanceTimersByTime(50)

    expect(socketMock.emit).toHaveBeenCalledWith(
      COLLAB_EVENTS.docUpdate,
      { update: expect.any(Uint8Array) },
      expect.any(Function),
    )
    expect(
      socketMock.emit.mock.calls.filter(([event]) => event === COLLAB_EVENTS.docUpdate),
    ).toHaveLength(1)

    provider.undoManager.undo()
    vi.advanceTimersByTime(50)

    expect(
      socketMock.emit.mock.calls.filter(([event]) => event === COLLAB_EVENTS.docUpdate),
    ).toHaveLength(2)
    provider.destroy()
  })

  it('re-sends an unacknowledged update and offline edits after reconnect', () => {
    type BoardElement = { id: string }

    const doc = new Y.Doc()
    const server = new Y.Doc()
    let acknowledgeDocUpdates = false

    socketMock.emit.mockImplementation((event: unknown, payload: unknown, ack: unknown) => {
      if (event === COLLAB_EVENTS.syncStep1 && typeof ack === 'function') {
        const { stateVector } = payload as { stateVector: Uint8Array }
        ;(ack as (response: unknown) => void)({
          update: Y.encodeStateAsUpdate(server, stateVector),
          stateVector: Y.encodeStateVector(server),
          n: 0,
        })
        return
      }

      if (event === COLLAB_EVENTS.docUpdate && typeof ack === 'function') {
        if (!acknowledgeDocUpdates) return

        const { update } = payload as { update: Uint8Array }
        Y.applyUpdate(server, update)
        ;(ack as (response: unknown) => void)({ ok: true, n: 1 })
      }
    })

    const provider = createBoardCollabProvider('board-id', doc)
    const elements = doc.getMap<BoardElement>('elements')
    const docUpdateEmits = () =>
      socketMock.emit.mock.calls.filter(([event]) => event === COLLAB_EVENTS.docUpdate)

    doc.transact(() => elements.set('in-flight', { id: 'in-flight' }), 'local')
    vi.advanceTimersByTime(50)

    expect(docUpdateEmits()).toHaveLength(1)

    // Соединение рвётся до ack: пакет ещё не подтверждён сервером.
    socketMock.connected = false
    fire('disconnect')

    doc.transact(() => elements.set('offline', { id: 'offline' }), 'local')
    vi.advanceTimersByTime(100)
    expect(docUpdateEmits()).toHaveLength(1)

    // Пока клиент был офлайн, на сервере тоже появилась правка.
    server.getMap<BoardElement>('elements').set('from-server', { id: 'from-server' })

    socketMock.connected = true
    acknowledgeDocUpdates = true
    fire('connect')
    vi.advanceTimersByTime(50)

    const expected = {
      'from-server': { id: 'from-server' },
      'in-flight': { id: 'in-flight' },
      offline: { id: 'offline' },
    }

    expect(elements.toJSON()).toEqual(expected)
    expect(server.getMap<BoardElement>('elements').toJSON()).toEqual(expected)
    provider.destroy()
  })
})

describe('authentication', () => {
  it('refreshes the token and reconnects after UNAUTHORIZED', async () => {
    refreshSessionMock.mockResolvedValue({ accessToken: 'new-token' })
    const provider = createBoardCollabProvider('board-id', new Y.Doc())
    provider.connect()

    fire('connect_error', unauthorizedError())

    await vi.waitFor(() => expect(refreshSessionMock).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(socketMock.connect).toHaveBeenCalledTimes(2))
    provider.destroy()
  })

  it('stops and reports UNAUTHORIZED when the refresh fails', async () => {
    refreshSessionMock.mockResolvedValue(null)
    const onConnectError = vi.fn()
    const provider = createBoardCollabProvider('board-id', new Y.Doc(), { onConnectError })
    provider.connect()

    fire('connect_error', unauthorizedError())

    await vi.waitFor(() => expect(onConnectError).toHaveBeenCalledWith({ code: 'UNAUTHORIZED' }))
    expect(socketMock.connect).toHaveBeenCalledTimes(1)
    expect(socketMock.io.reconnection).toHaveBeenCalledWith(false)
    provider.destroy()
  })

  it('does not refresh the token twice for one failed connection', async () => {
    refreshSessionMock.mockResolvedValue({ accessToken: 'new-token' })
    const onConnectError = vi.fn()
    const provider = createBoardCollabProvider('board-id', new Y.Doc(), { onConnectError })
    provider.connect()

    fire('connect_error', unauthorizedError())
    await vi.waitFor(() => expect(socketMock.connect).toHaveBeenCalledTimes(2))

    fire('connect_error', unauthorizedError())

    await vi.waitFor(() => expect(onConnectError).toHaveBeenCalledWith({ code: 'UNAUTHORIZED' }))
    expect(refreshSessionMock).toHaveBeenCalledTimes(1)
    expect(socketMock.io.reconnection).toHaveBeenCalledWith(false)
    provider.destroy()
  })

  it('does not reconnect from a stale refresh after an explicit disconnect', async () => {
    let resolveRefresh: (value: unknown) => void = () => {}
    refreshSessionMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve
      }),
    )
    const provider = createBoardCollabProvider('board-id', new Y.Doc())
    provider.connect()

    fire('connect_error', unauthorizedError())
    await vi.waitFor(() => expect(refreshSessionMock).toHaveBeenCalledTimes(1))

    provider.disconnect()
    resolveRefresh({ accessToken: 'new-token' })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(socketMock.connect).toHaveBeenCalledTimes(1)

    provider.connect()
    expect(socketMock.connect).toHaveBeenCalledTimes(2)
    provider.destroy()
  })

  it('ignores a failed stale refresh after an explicit disconnect', async () => {
    let resolveRefresh: (value: unknown) => void = () => {}
    refreshSessionMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve
      }),
    )
    const onConnectError = vi.fn()
    const provider = createBoardCollabProvider('board-id', new Y.Doc(), { onConnectError })
    provider.connect()

    fire('connect_error', unauthorizedError())
    await vi.waitFor(() => expect(refreshSessionMock).toHaveBeenCalledTimes(1))

    provider.disconnect()
    resolveRefresh(null)
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onConnectError).not.toHaveBeenCalled()
    expect(socketMock.connect).toHaveBeenCalledTimes(1)
    provider.destroy()
  })
})
