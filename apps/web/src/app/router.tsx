import { createBrowserRouter } from 'react-router'
import { AuthGuard, GuestGuard } from '@/features/auth'
import { BoardPage } from '@/pages/board'
import { BoardsPage } from '@/pages/boards'
import { HomePage } from '@/pages/home'
import { LoginPage } from '@/pages/login'
import { NotFoundPage } from '@/pages/not-found'
import { RegisterPage } from '@/pages/register'
import { routes } from '@/shared/config/routes'
import { AuthenticatedRoute } from './AuthenticatedRoute'

export const router = createBrowserRouter([
  {
    element: <GuestGuard />,
    children: [
      { path: routes.login, element: <LoginPage /> },
      { path: routes.register, element: <RegisterPage /> },
    ],
  },
  {
    element: <AuthGuard />,
    children: [
      {
        element: <AuthenticatedRoute />,
        children: [
          { path: routes.root, element: <HomePage /> },
          { path: routes.workspaceBoards, element: <BoardsPage /> },
          { path: routes.board, element: <BoardPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
