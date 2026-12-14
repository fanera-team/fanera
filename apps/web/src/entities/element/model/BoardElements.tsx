import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createElementsStore, ElementsContext } from './elementsStore'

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
  useLayoutEffect(() => {
    boards?.set(boardId, store)
  }, [boards, boardId, store])
  return <ElementsContext value={store}>{children}</ElementsContext>
}
