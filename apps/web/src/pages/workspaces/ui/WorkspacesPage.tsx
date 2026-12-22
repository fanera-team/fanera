import { useCurrentUser } from '@/entities/user'
import { WorkspacesCatalog } from './WorkspacesCatalog'

export function WorkspacesPage() {
  const { data: user } = useCurrentUser()

  return (
    <div className="px-4 py-10 sm:px-8 sm:py-16 xl:py-24">
      {user && <WorkspacesCatalog userId={user.id} />}
    </div>
  )
}
