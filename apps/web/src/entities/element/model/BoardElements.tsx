import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from '@/shared/components/ui'
import { i18n } from '@/shared/lib/i18n'
import { createElementsStore, ElementsContext } from './elementsStore'
import { createBoardDocument, BoardDocumentContext, type BoardDocument } from './board-document'
import { createBoardCollabProvider, type BoardCollabProvider } from './board-sync'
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

  const [documentVersion, setDocumentVersion] = useState(0)

  const document = useMemo(() => {
    if (!session) {
      const readOnly = documentVersion > 0 && store.getState().readOnly
      return createBoardDocument(boardId, { readOnly })
    }
    const cached = session.documents.get(boardId)
    if (cached) return cached
    const created = createBoardDocument(boardId)
    session.documents.set(boardId, created)
    return created
  }, [session, boardId, documentVersion, store])

  useEffect(() => {
    let active = true
    const persistence = session ? createBoardPersistence(session.userId, document) : null
    let provider: BoardCollabProvider | null = null

    const restoreDocument = async () => {
      if (!active) return
      provider?.destroy()
      if (persistence) {
        if (typeof persistence.clear === 'function') await persistence.clear()
        else await persistence.destroy()
      }
      if (!active) return

      if (session) {
        const restored = createBoardDocument(boardId, { readOnly: true })
        session.documents.set(boardId, restored)
      }
      setDocumentVersion((version) => version + 1)
    }

    provider = createBoardCollabProvider(boardId, document.doc, {
      onDocUpdateFailure(ack) {
        if (ack.code !== 'FORBIDDEN' || document.readOnly) return
        document.readOnly = true
        store.getState().setReadOnly(true)
        toast.error(i18n.t('board.changesNotApplied'))
        void restoreDocument()
      },
    })

    const connect = () => {
      if (active) provider?.connect()
    }

    if (persistence) {
      void persistence.whenSynced.then(connect, connect)
    } else {
      connect()
    }

    return () => {
      active = false
      provider?.destroy()
      void persistence?.destroy()
    }
  }, [boardId, document, session, store])

  return (
    <BoardDocumentContext value={document}>
      <ElementsContext value={store}>{children}</ElementsContext>
    </BoardDocumentContext>
  )
}
