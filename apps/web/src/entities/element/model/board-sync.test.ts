import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { createBoardCollabProvider } from './board-sync'

const socketMock = vi.hoisted(() => {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>()

  return {
    listeners,
    connected: true,
    io: { opts: { reconnection: true } },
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
  }
})

vi.mock('../api/collab/create-collab-socket', () => ({
  createCollabSocket: () => socketMock,
}))

function fire(event: string, ...args: unknown[]) {
  for (const listener of socketMock.listeners.get(event) ?? []) listener(...args)
}

beforeEach(() => {
  socketMock.listeners.clear()
  socketMock.emit.mockReset()
  socketMock.on.mockClear()
  socketMock.off.mockClear()
  socketMock.connect.mockClear()
  socketMock.disconnect.mockClear()
  socketMock.io.opts.reconnection = true
  socketMock.connected = true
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
