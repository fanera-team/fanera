import { IndexeddbPersistence } from 'y-indexeddb'
import type { BoardDocument } from './board-document'

export type BoardPersistence = {
  whenSynced: Promise<void>
  destroy: () => Promise<void>
}

/** Имя базы содержит пользователя, чтобы локальные копии не смешивались между аккаунтами. */
export function getBoardDatabaseName(userId: string, boardId: string) {
  return `fanera:board:${userId}:${boardId}`
}

/** Создаёт локальное хранилище доски; возвращает null, если IndexedDB недоступна. */
export function createBoardPersistence(
  userId: string,
  document: BoardDocument,
): BoardPersistence | null {
  if (typeof indexedDB === 'undefined') return null

  const persistence = new IndexeddbPersistence(
    getBoardDatabaseName(userId, document.boardId),
    document.doc,
  )

  return {
    whenSynced: persistence.whenSynced.then(() => undefined),
    destroy: () => persistence.destroy(),
  }
}
