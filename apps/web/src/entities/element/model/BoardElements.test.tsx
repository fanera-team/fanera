import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import * as Y from 'yjs'
import { toast } from '@/shared/components/ui'
import { BoardElements, BoardSession } from './BoardElements'
import type { BoardCollabProviderOptions } from './board-sync'
import {
  addBoardElement,
  getBoardElements,
  useBoardDocument,
  type BoardDocument,
} from './board-document'
import { useElementsStore } from './elementsStore'
import { createStickyElement } from '../lib/factories'

const mocks = vi.hoisted(() => {
  const connect = vi.fn()
  const providerDestroy = vi.fn()
  const createProvider = vi.fn((_boardId: string, _doc: unknown, _options: unknown) => ({
    connect,
    destroy: providerDestroy,
  }))
  const persistenceDestroy = vi.fn()
  const clearPersistence = vi.fn()
  const createPersistence = vi.fn((_userId: string, _document: BoardDocument) => ({
    whenSynced: Promise.resolve(),
    destroy: persistenceDestroy,
    clear: clearPersistence,
  }))
  return {
    connect,
    providerDestroy,
    createProvider,
    persistenceDestroy,
    clearPersistence,
    createPersistence,
  }
})

vi.mock('./board-sync', () => ({ createBoardCollabProvider: mocks.createProvider }))
vi.mock('./board-persistence', () => ({ createBoardPersistence: mocks.createPersistence }))

beforeEach(() => {
  mocks.connect.mockReset()
  mocks.providerDestroy.mockReset()
  mocks.persistenceDestroy.mockReset()
  mocks.clearPersistence.mockReset()
  mocks.createProvider.mockClear()
  mocks.createPersistence.mockReset()
  mocks.createPersistence.mockImplementation(() => ({
    whenSynced: Promise.resolve(),
    destroy: mocks.persistenceDestroy,
    clear: mocks.clearPersistence,
  }))
})

function DocumentProbe({
  onDocument,
  onStore,
}: {
  onDocument: (document: BoardDocument) => void
  onStore?: (store: ReturnType<typeof useElementsStore>) => void
}) {
  const document = useBoardDocument()
  const store = useElementsStore()
  onDocument(document)
  onStore?.(store)
  return null
}

test('сохраняет документ доски при возврате в рамках сессии', () => {
  const documents: BoardDocument[] = []
  const renderBoard = (boardId: string) => (
    <BoardSession userId="user-1">
      <BoardElements boardId={boardId}>
        <DocumentProbe onDocument={(document) => documents.push(document)} />
      </BoardElements>
    </BoardSession>
  )
  const { rerender, unmount } = render(renderBoard('board-1'))
  const first = documents.at(-1)
  expect(first?.boardId).toBe('board-1')

  rerender(renderBoard('board-2'))
  expect(documents.at(-1)?.boardId).toBe('board-2')

  rerender(renderBoard('board-1'))
  expect(documents.at(-1)).toBe(first)
  unmount()
})

test('подключает синхронизацию только после загрузки локальной копии', async () => {
  let resolveSync: () => void = () => {}
  const whenSynced = new Promise<void>((resolve) => {
    resolveSync = resolve
  })
  mocks.createPersistence.mockImplementation(() => ({
    whenSynced,
    destroy: mocks.persistenceDestroy,
    clear: mocks.clearPersistence,
  }))

  const { unmount } = render(
    <BoardSession userId="user-1">
      <BoardElements boardId="board-1">
        <span />
      </BoardElements>
    </BoardSession>,
  )

  expect(mocks.createPersistence).toHaveBeenCalledTimes(1)
  const [userId, document] = mocks.createPersistence.mock.calls[0]!
  expect(userId).toBe('user-1')
  expect(document.boardId).toBe('board-1')
  expect(mocks.connect).not.toHaveBeenCalled()

  resolveSync()
  await waitFor(() => expect(mocks.connect).toHaveBeenCalledTimes(1))

  unmount()
  expect(mocks.providerDestroy).toHaveBeenCalledTimes(1)
  expect(mocks.persistenceDestroy).toHaveBeenCalledTimes(1)
})

test('не подключает сокет, если доска закрыта до загрузки локальной копии', async () => {
  let resolveSync: () => void = () => {}
  const whenSynced = new Promise<void>((resolve) => {
    resolveSync = resolve
  })
  mocks.createPersistence.mockImplementation(() => ({
    whenSynced,
    destroy: mocks.persistenceDestroy,
    clear: mocks.clearPersistence,
  }))

  const { unmount } = render(
    <BoardSession userId="user-1">
      <BoardElements boardId="board-1">
        <span />
      </BoardElements>
    </BoardSession>,
  )
  unmount()

  resolveSync()
  await Promise.resolve()
  await Promise.resolve()

  expect(mocks.connect).not.toHaveBeenCalled()
  expect(mocks.providerDestroy).toHaveBeenCalledTimes(1)
  expect(mocks.persistenceDestroy).toHaveBeenCalledTimes(1)
})

test('без BoardSession работает без локального хранилища', () => {
  render(
    <BoardElements boardId="board-1">
      <span />
    </BoardElements>,
  )

  expect(mocks.createPersistence).not.toHaveBeenCalled()
  expect(mocks.connect).toHaveBeenCalledTimes(1)
})

test('после FORBIDDEN отключает редактирование, сообщает и восстанавливает документ', async () => {
  const events: string[] = []
  const documents: BoardDocument[] = []
  let store: ReturnType<typeof useElementsStore> | undefined
  const server = new Y.Doc()
  const serverElements = server.getMap<Y.Map<unknown>>('elements')
  const serverElement = new Y.Map<unknown>()
  serverElement.set('id', 'from-server')
  serverElements.set('from-server', serverElement)
  const serverUpdate = Y.encodeStateAsUpdate(server)
  let providerIndex = 0

  mocks.createProvider.mockImplementation((_boardId, doc, _options) => {
    const index = providerIndex
    providerIndex += 1
    let destroyed = false
    events.push(`create-${index}`)

    return {
      connect: vi.fn(() => {
        events.push(`connect-${index}`)
        if (index > 0) Y.applyUpdate(doc as Y.Doc, serverUpdate, 'remote')
      }),
      destroy: vi.fn(() => {
        if (destroyed) return
        destroyed = true
        events.push(`destroy-${index}`)
      }),
    }
  })
  const toastError = vi.spyOn(toast, 'error').mockImplementation(() => {
    events.push('notify')
    expect(store?.getState().readOnly).toBe(true)
    expect(documents.at(-1)?.readOnly).toBe(true)
    return ''
  })
  mocks.clearPersistence.mockImplementation(async () => {
    events.push('clear')
  })

  const { unmount } = render(
    <BoardSession userId="user-1">
      <BoardElements boardId="board-1">
        <DocumentProbe
          onDocument={(document) => documents.push(document)}
          onStore={(value) => {
            store = value
          }}
        />
      </BoardElements>
    </BoardSession>,
  )

  await waitFor(() => expect(events).toContain('connect-0'))
  const oldDocument = documents.at(-1)!
  const localSticky = createStickyElement({
    x: 0,
    y: 0,
    w: 120,
    h: 120,
    z: '1',
    createdBy: 'user-1',
  })
  addBoardElement(oldDocument, localSticky)

  const options = mocks.createProvider.mock.calls[0]?.[2] as BoardCollabProviderOptions | undefined
  act(() => {
    options?.onDocUpdateFailure?.({ ok: false, code: 'FORBIDDEN' })
  })

  await waitFor(() => expect(documents.at(-1)).not.toBe(oldDocument))
  const newDocument = documents.at(-1)!
  expect(newDocument.readOnly).toBe(true)
  expect(oldDocument.readOnly).toBe(true)
  expect(store?.getState().readOnly).toBe(true)

  await waitFor(() =>
    expect(getBoardElements(newDocument).map((element) => element.id)).toEqual(['from-server']),
  )
  expect(getBoardElements(oldDocument).map((element) => element.id)).toContain(localSticky.id)

  addBoardElement(newDocument, localSticky)
  expect(getBoardElements(newDocument).map((element) => element.id)).toEqual(['from-server'])
  expect(events).toEqual([
    'create-0',
    'connect-0',
    'notify',
    'destroy-0',
    'clear',
    'create-1',
    'connect-1',
  ])

  toastError.mockRestore()
  server.destroy()
  unmount()
})
