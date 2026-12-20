import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { generatePath, NavLink, useMatch } from 'react-router'
import { boardQueryOptions } from '@/entities/board'
import { CreateWorkspaceDialog } from '@/features/create-workspace'
import { WorkspaceSwitcher } from '@/features/switch-workspace'
import { Button, Icon, Logo } from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'
import { cn } from '@/shared/lib/utils'

export interface SidebarProps {
  open: boolean
  pinned: boolean
  onClose: () => void
  onPinnedChange: (pinned: boolean) => void
  userId: string
  className?: string
}

export function Sidebar({
  open,
  pinned,
  onClose,
  onPinnedChange,
  userId,
  className,
}: SidebarProps) {
  const { t } = useTranslation('ui')
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false)

  const workspaceMatch = useMatch(routes.workspaceBoards)
  const boardMatch = useMatch(routes.board)
  const boardQuery = useQuery(boardQueryOptions(userId, boardMatch?.params.boardId ?? null))
  const currentWorkspaceId = workspaceMatch?.params.workspaceId ?? boardQuery.data?.workspaceId

  if (!open) return null

  return (
    <>
      <aside
        id="app-sidebar"
        aria-label={t('navigation.sidebar')}
        data-pinned={pinned}
        className={cn(
          'border-border bg-sidebar text-sidebar-foreground w-63 flex h-dvh shrink-0 flex-col border-r',
          className,
        )}
      >
        <div className="h-18 border-border px-4 flex items-center justify-between border-b">
          <Logo size={24} kind="lockup" />
          <div className="gap-1 flex items-center">
            <Button
              variant="ghost"
              size="icon-s"
              className="size-9"
              aria-label={t(pinned ? 'navigation.unpinSidebar' : 'navigation.pinSidebar')}
              aria-pressed={pinned}
              onClick={() => onPinnedChange(!pinned)}
            >
              <Icon name={pinned ? 'pin-off' : 'pin'} size="s" />
            </Button>
            <Button
              variant="ghost"
              size="icon-s"
              className="size-9"
              aria-label={t('navigation.closeSidebar')}
              onClick={onClose}
            >
              <Icon name="x" size="s" />
            </Button>
          </div>
        </div>

        <nav
          className="min-h-0 gap-4 p-4 flex flex-1 flex-col overflow-y-auto"
          aria-label={t('navigation.sidebar')}
        >
          <WorkspaceSwitcher
            userId={userId}
            currentWorkspaceId={currentWorkspaceId}
            onCreateWorkspace={() => setCreateWorkspaceOpen(true)}
          />
          {currentWorkspaceId && (
            <Button
              variant="ghost"
              className="px-2.5 justify-start"
              render={
                <NavLink
                  to={generatePath(routes.workspaceBoards, { workspaceId: currentWorkspaceId })}
                />
              }
            >
              <Icon name="list" />
              {t('navigation.allBoards')}
            </Button>
          )}
        </nav>
      </aside>

      <CreateWorkspaceDialog
        userId={userId}
        open={createWorkspaceOpen}
        onOpenChange={setCreateWorkspaceOpen}
      />
    </>
  )
}
