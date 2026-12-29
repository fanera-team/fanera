import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { applySyncStep1Response, createSyncStep1 } from './sync-protocol'

type BoardElement = { id: string; text: string }

function addElement(doc: Y.Doc, id: string) {
  doc.getMap<BoardElement>('elements').set(id, { id, text: `text-${id}` })
}

function elements(doc: Y.Doc) {
  return doc.getMap<BoardElement>('elements').toJSON()
}

describe('createSyncStep1', () => {
  it('describes the state the client already has', () => {
    const server = new Y.Doc()
    addElement(server, 'shared')
    const client = new Y.Doc()
    Y.applyUpdate(client, Y.encodeStateAsUpdate(server))

    // У клиента нет ничего нового: дифф для него должен быть пустым.
    const diff = Y.encodeStateAsUpdate(server, createSyncStep1(client))
    const receiver = new Y.Doc()
    Y.applyUpdate(receiver, diff)

    expect(elements(receiver)).toEqual({})
  })
})

describe('applySyncStep1Response', () => {
  it('applies the server changes with the remote origin', () => {
    const client = new Y.Doc()
    const server = new Y.Doc()
    addElement(server, 'from-server')
    const origins: unknown[] = []
    client.on('update', (_update, origin) => origins.push(origin))

    applySyncStep1Response(client, {
      update: Y.encodeStateAsUpdate(server),
      stateVector: Y.encodeStateVector(server),
    })

    expect(elements(client)).toEqual({
      'from-server': { id: 'from-server', text: 'text-from-server' },
    })
    expect(origins).toEqual(['remote'])
  })

  it('returns the changes the server is missing', () => {
    const client = new Y.Doc()
    const server = new Y.Doc()
    addElement(client, 'from-client')
    addElement(server, 'from-server')

    const clientUpdate = applySyncStep1Response(client, {
      update: Y.encodeStateAsUpdate(server, createSyncStep1(client)),
      stateVector: Y.encodeStateVector(server),
    })
    Y.applyUpdate(server, clientUpdate, 'remote')

    expect(elements(client)).toEqual({
      'from-client': { id: 'from-client', text: 'text-from-client' },
      'from-server': { id: 'from-server', text: 'text-from-server' },
    })
    expect(elements(server)).toEqual(elements(client))
  })

  it('does not emit an update for the returned client diff', () => {
    const client = new Y.Doc()
    const server = new Y.Doc()
    addElement(client, 'from-client')
    addElement(server, 'from-server')
    const origins: unknown[] = []
    client.on('update', (_update, origin) => origins.push(origin))

    applySyncStep1Response(client, {
      update: Y.encodeStateAsUpdate(server),
      stateVector: Y.encodeStateVector(server),
    })

    expect(origins).toEqual(['remote'])
  })

  it('is idempotent when the same response is applied twice', () => {
    const client = new Y.Doc()
    const server = new Y.Doc()
    addElement(server, 'from-server')
    const response = {
      update: Y.encodeStateAsUpdate(server),
      stateVector: Y.encodeStateVector(server),
    }

    applySyncStep1Response(client, response)
    applySyncStep1Response(client, response)

    expect(elements(client)).toEqual({
      'from-server': { id: 'from-server', text: 'text-from-server' },
    })
    expect(elements(client)).toEqual(elements(server))
  })
})
