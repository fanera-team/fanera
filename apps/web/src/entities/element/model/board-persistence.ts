import { IndexeddbPersistence } from 'y-indexeddb'
import type { BoardDocument } from './board-document'

export type BoardPersistence = {
  whenSynced: Promise<void>
  destroy: () => Promise<void>
  clear?: () => Promise<void>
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

  const name = getBoardDatabaseName(userId, document.boardId)
  const persistence = new IndexeddbPersistence(name, document.doc)
  let destroyed = false

  const destroy = async () => {
    if (destroyed) return
    destroyed = true
    await persistence.destroy()
  }

  return {
    whenSynced: persistence.whenSynced.then(() => undefined),
    destroy,
    async clear() {
      await destroy()
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name)
        request.onsuccess = () => resolve()
        request.onerror = () => reject(request.error ?? new Error('Failed to clear board storage'))
        // Другая вкладка может держать соединение; ждать её закрытия нельзя,
        // иначе восстановление документа зависнет без обратной связи.
        request.onblocked = () => resolve()
      })
    },
  }
}
