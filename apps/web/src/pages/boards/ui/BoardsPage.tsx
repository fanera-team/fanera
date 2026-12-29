import { useParams } from 'react-router'
import { useAuthQuery } from '@/features/auth'
import { BoardsCatalog } from './BoardsCatalog'

export function BoardsPage() {
  const { workspaceId } = useParams<'workspaceId'>()
  const { data: user } = useAuthQuery()

  if (!workspaceId || !user) return null

  return (
    <div className="px-4 pt-6 pb-12 sm:px-8 sm:pt-11">
      <BoardsCatalog userId={user.id} workspaceId={workspaceId} />
    </div>
  )
}
