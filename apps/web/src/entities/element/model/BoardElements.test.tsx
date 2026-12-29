import { render, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { BoardElements, BoardSession } from './BoardElements'
import { useBoardDocument, type BoardDocument } from './board-document'

const mocks = vi.hoisted(() => {
  const connect = vi.fn()
  const providerDestroy = vi.fn()
  const createProvider = vi.fn((_boardId: string, _doc: unknown) => ({
    connect,
    destroy: providerDestroy,
  }))
  const persistenceDestroy = vi.fn()
  const createPersistence = vi.fn((_userId: string, _document: BoardDocument) => ({
    whenSynced: Promise.resolve(),
    destroy: persistenceDestroy,
  }))
  return {
    connect,
    providerDestroy,
    createProvider,
    persistenceDestroy,
    createPersistence,
  }
})

vi.mock('./board-sync', () => ({ createBoardCollabProvider: mocks.createProvider }))
vi.mock('./board-persistence', () => ({ createBoardPersistence: mocks.createPersistence }))

beforeEach(() => {
  mocks.connect.mockReset()
  mocks.providerDestroy.mockReset()
  mocks.persistenceDestroy.mockReset()
  mocks.createProvider.mockClear()
  mocks.createPersistence.mockReset()
  mocks.createPersistence.mockImplementation(() => ({
    whenSynced: Promise.resolve(),
    destroy: mocks.persistenceDestroy,
  }))
})

function DocumentProbe({ onDocument }: { onDocument: (document: BoardDocument) => void }) {
  const document = useBoardDocument()
  onDocument(document)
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
