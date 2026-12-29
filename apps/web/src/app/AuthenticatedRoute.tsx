import { Outlet, useNavigate, useOutletContext } from 'react-router'
import { useLogoutMutation, type AuthOutletContext } from '@/features/auth'
import { BoardSession } from '@/entities/element'
import { routes } from '@/shared/config/routes'
import { AuthenticatedLayout } from './AuthenticatedLayout'

export function AuthenticatedRoute() {
  const { user } = useOutletContext<AuthOutletContext>()
  const navigate = useNavigate()
  const logout = useLogoutMutation()

  return (
    <AuthenticatedLayout
      user={user}
      onHome={() => void navigate(routes.workspaces)}
      onSignOut={logout.isPending ? undefined : () => logout.mutate(undefined)}
    >
      <BoardSession key={user.id} userId={user.id}>
        <Outlet />
      </BoardSession>
    </AuthenticatedLayout>
  )
}
