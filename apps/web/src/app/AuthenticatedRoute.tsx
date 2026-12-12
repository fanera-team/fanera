import { Outlet, useNavigate, useOutletContext } from 'react-router'
import { useLogoutMutation, type AuthOutletContext } from '@/features/auth'
import { CreateWorkspaceDialog } from '@/features/create-workspace'
import { routes } from '@/shared/config/routes'
import { AuthenticatedLayout } from './AuthenticatedLayout'

export function AuthenticatedRoute() {
  const { user } = useOutletContext<AuthOutletContext>()
  const navigate = useNavigate()
  const logout = useLogoutMutation()

  return (
    <AuthenticatedLayout
      user={user}
      headerActions={<CreateWorkspaceDialog key={user.id} userId={user.id} />}
      onHome={() => void navigate(routes.workspaces)}
      onSignOut={logout.isPending ? undefined : () => logout.mutate(undefined)}
    >
      <Outlet />
    </AuthenticatedLayout>
  )
}
