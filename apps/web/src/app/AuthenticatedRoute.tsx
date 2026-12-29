import { Outlet, useOutletContext } from 'react-router'
import { useLogoutMutation, type AuthOutletContext } from '@/features/auth'
import { BoardSession } from '@/entities/element'
import { AuthenticatedLayout } from './AuthenticatedLayout'

export function AuthenticatedRoute() {
  const { user } = useOutletContext<AuthOutletContext>()
  const logout = useLogoutMutation()

  return (
    <AuthenticatedLayout
      user={user}
      onSignOut={logout.isPending ? undefined : () => logout.mutate(undefined)}
    >
      <BoardSession key={user.id} userId={user.id}>
        <Outlet />
      </BoardSession>
    </AuthenticatedLayout>
  )
}
