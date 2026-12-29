import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createElementsStore, ElementsContext } from './elementsStore'
import { createBoardDocument, BoardDocumentContext, type BoardDocument } from './board-document'
import { createBoardCollabProvider } from './board-sync'
import { createBoardPersistence } from './board-persistence'

type ElementsStore = ReturnType<typeof createElementsStore>

type BoardSessionValue = {
  userId: string
  stores: Map<string, ElementsStore>
  documents: Map<string, BoardDocument>
}

const BoardsContext = createContext<BoardSessionValue | null>(null)

export function BoardSession({ userId, children }: { userId: string; children: ReactNode }) {
  // До T2-14 хранилища живут только в рамках текущей авторизованной сессии.
  const [session] = useState<BoardSessionValue>(() => ({
    userId,
    stores: new Map(),
    documents: new Map(),
  }))
  return <BoardsContext value={session}>{children}</BoardsContext>
}

export function BoardElements({ boardId, children }: { boardId: string; children: ReactNode }) {
  const session = useContext(BoardsContext)

  const store = useMemo(() => {
    if (!session) return createElementsStore()
    const cached = session.stores.get(boardId)
    if (cached) return cached
    const created = createElementsStore()
    session.stores.set(boardId, created)
    return created
  }, [session, boardId])

  const document = useMemo(() => {
    if (!session) return createBoardDocument(boardId)
    const cached = session.documents.get(boardId)
    if (cached) return cached
    const created = createBoardDocument(boardId)
    session.documents.set(boardId, created)
    return created
  }, [session, boardId])

  useEffect(() => {
    const provider = createBoardCollabProvider(boardId, document.doc)
    const persistence = session ? createBoardPersistence(session.userId, document) : null
    let active = true

    const connect = () => {
      if (active) provider.connect()
    }

    if (persistence) {
      void persistence.whenSynced.then(connect, connect)
    } else {
      connect()
    }

    return () => {
      active = false
      provider.destroy()
      void persistence?.destroy()
    }
  }, [boardId, document, session])

  return (
    <BoardDocumentContext value={document}>
      <ElementsContext value={store}>{children}</ElementsContext>
    </BoardDocumentContext>
  )
}
