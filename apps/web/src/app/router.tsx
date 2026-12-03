import { createBrowserRouter, Navigate } from 'react-router'
import { AuthGuard, GuestGuard } from '@/features/auth'
import { BoardsPage } from '@/pages/boards'
import { LoginPage } from '@/pages/login'
import { RegisterPage } from '@/pages/register'
import { PrivateLayout, PublicLayout } from './layouts'

export const router = createBrowserRouter([
  {
    element: <GuestGuard />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },
    ],
  },
  {
    element: <AuthGuard />,
    children: [
      {
        element: <PrivateLayout />,
        children: [{ path: '/boards', element: <BoardsPage /> }],
      },
    ],
  },
  { path: '*', element: <Navigate to="/boards" replace /> },
])
