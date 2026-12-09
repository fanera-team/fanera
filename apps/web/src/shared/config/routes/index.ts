export const routes = {
  root: '/',
  login: '/login',
  register: '/register',
  boards: '/boards',
  board: '/b/:boardId',
  workspaces: '/workspaces',
  workspaceBoards: '/w/:workspaceId',
} as const
