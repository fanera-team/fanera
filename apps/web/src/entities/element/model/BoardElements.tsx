import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createElementsStore, ElementsContext } from './elementsStore'
import { createBoardDocument, BoardDocumentContext } from './board-document'
import { createBoardCollabProvider } from './board-sync'

type ElementsStore = ReturnType<typeof createElementsStore>
const BoardsContext = createContext<Map<string, ElementsStore> | null>(null)

export function BoardSession({ children }: { children: ReactNode }) {
  // До T2-14 хранилища живут только в рамках текущей авторизованной сессии.
  const [boards] = useState(() => new Map<string, ElementsStore>())
  return <BoardsContext value={boards}>{children}</BoardsContext>
}

export function BoardElements({ boardId, children }: { boardId: string; children: ReactNode }) {
  const boards = useContext(BoardsContext)
  const store = useMemo(() => boards?.get(boardId) ?? createElementsStore(), [boards, boardId])
  const document = useMemo(() => createBoardDocument(boardId), [boardId])

  useLayoutEffect(() => {
    boards?.set(boardId, store)
  }, [boards, boardId, store])

  useEffect(() => {
    const provider = createBoardCollabProvider(boardId, document.doc)
    provider.connect()
    return () => provider.destroy()
  }, [boardId, document])

  return (
    <BoardDocumentContext value={document}>
      <ElementsContext value={store}>{children}</ElementsContext>
    </BoardDocumentContext>
  )
}
