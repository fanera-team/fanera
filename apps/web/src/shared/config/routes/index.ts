export const routes = {
  root: '/',
  login: '/login',
  register: '/register',
  workspaces: '/workspaces',
  workspaceBoards: '/w/:workspaceId',
  board: '/b/:boardId',
} as const
