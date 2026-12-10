export const routes = {
  root: '/',
  login: '/login',
  register: '/register',
  boards: '/boards',
  board: '/b/:boardId',
  workspaces: '/workspaces',
  workspaceBoards: '/w/:workspaceId',
} as const

/** Адрес конкретной доски: в маршруте параметр нужно подставить, а не отдать шаблон. */
export function boardPath(boardId: string): string {
  return `/b/${boardId}`
}
