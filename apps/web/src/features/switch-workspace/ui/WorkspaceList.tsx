import type { Workspace } from '@fanera/contracts'
import { useTranslation } from 'react-i18next'
import { DropdownMenuItem, Icon, Spinner } from '@/shared/components/ui'
import { WorkspaceInitial } from './WorkspaceInitial'

interface WorkspaceListProps {
  workspaces: Workspace[]
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  currentWorkspaceId?: string
  onSelect: (workspaceId: string) => void
}

export function WorkspaceList({
  workspaces,
  isLoading,
  isError,
  onRetry,
  currentWorkspaceId,
  onSelect,
}: WorkspaceListProps) {
  const { t } = useTranslation('ui')

  if (isLoading) {
    return (
      <div
        role="status"
        className="gap-2 px-3 py-2 text-muted-foreground text-xs flex items-center"
      >
        <Spinner size={16} />
        {t('workspaces.loading')}
      </div>
    )
  }

  if (isError) {
    return (
      <>
        <p role="alert" className="px-3 py-2 text-muted-foreground text-xs">
          {t('workspaces.errorTitle')}
        </p>
        <DropdownMenuItem closeOnClick={false} onClick={onRetry}>
          {t('workspaces.retry')}
        </DropdownMenuItem>
      </>
    )
  }

  if (workspaces.length === 0) {
    return (
      <p role="status" className="px-3 py-2 text-muted-foreground text-xs">
        {t('workspaces.emptyTitle')}
      </p>
    )
  }

  return (
    <>
      {workspaces.map((workspace) => (
        <DropdownMenuItem
          key={workspace.id}
          aria-current={workspace.id === currentWorkspaceId ? 'true' : undefined}
          className="gap-2.5 aria-current:font-semibold"
          onClick={() => onSelect(workspace.id)}
        >
          <WorkspaceInitial name={workspace.name} />
          <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
          {workspace.id === currentWorkspaceId && (
            <Icon name="check" size="s" className="text-primary shrink-0" />
          )}
        </DropdownMenuItem>
      ))}
    </>
  )
}
