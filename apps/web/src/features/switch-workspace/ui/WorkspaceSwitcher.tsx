import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { generatePath, useNavigate } from 'react-router'
import { workspaceListOptions } from '@/entities/workspace'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Icon,
} from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'
import { WorkspaceInitial } from './WorkspaceInitial'
import { WorkspaceList } from './WorkspaceList'

interface WorkspaceSwitcherProps {
  userId: string
  currentWorkspaceId?: string
  onCreateWorkspace: () => void
}

export function WorkspaceSwitcher({
  userId,
  currentWorkspaceId,
  onCreateWorkspace,
}: WorkspaceSwitcherProps) {
  const { t } = useTranslation('ui')
  const navigate = useNavigate()
  const workspacesQuery = useQuery(workspaceListOptions(userId))

  const workspaces = workspacesQuery.data?.items ?? []
  const currentWorkspace = workspaces.find(({ id }) => id === currentWorkspaceId)
  const label = currentWorkspace?.name ?? t('navigation.spaces')
  const isLoading =
    workspacesQuery.isPending || (workspacesQuery.isError && workspacesQuery.isFetching)

  function openWorkspace(workspaceId: string) {
    if (workspaceId === currentWorkspaceId) return
    void navigate(generatePath(routes.workspaceBoards, { workspaceId }))
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="min-w-0 gap-2 px-2.5 w-full justify-between"
          />
        }
      >
        <span className="gap-2 min-w-0 flex items-center">
          <WorkspaceInitial name={currentWorkspace?.name} />
          <span className="truncate">{label}</span>
        </span>
        <Icon name="chevron-down" size="s" className="text-muted-foreground shrink-0" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="min-w-55 w-(--anchor-width)">
        <WorkspaceList
          workspaces={workspaces}
          isLoading={isLoading}
          isError={workspacesQuery.isError}
          onRetry={() => void workspacesQuery.refetch()}
          currentWorkspaceId={currentWorkspaceId}
          onSelect={openWorkspace}
        />

        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onCreateWorkspace}>
          <Icon name="plus" size="s" />
          {t('navigation.createSpace')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
