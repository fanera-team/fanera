import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { generatePath, useNavigate } from 'react-router'
import { workspaceListOptions } from '@/entities/workspace'
import { CreateWorkspaceDialog } from '@/features/create-workspace'
import { Button, CatalogMessage, Spinner, WorkspaceRow } from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'

export function WorkspacesCatalog({ userId }: { userId: string }) {
  const { t } = useTranslation('ui')
  const navigate = useNavigate()
  const { data, isPending, refetch } = useQuery(workspaceListOptions(userId))

  let content: ReactNode
  if (isPending) {
    content = <Spinner size={32} label={t('workspaces.loading')} className="self-center" />
  } else if (!data) {
    content = (
      <CatalogMessage
        role="alert"
        title={t('workspaces.errorTitle')}
        description={t('workspaces.errorDescription')}
      >
        <Button type="button" variant="outline" onClick={() => void refetch()}>
          {t('workspaces.retry')}
        </Button>
      </CatalogMessage>
    )
  } else if (data.items.length === 0) {
    content = (
      <CatalogMessage
        role="status"
        title={t('workspaces.emptyTitle')}
        description={t('workspaces.emptyDescription')}
      />
    )
  } else {
    content = (
      <ul className="gap-3 grid">
        {data.items.map((workspace) => (
          <li key={workspace.id}>
            <WorkspaceRow
              name={workspace.name}
              role={workspace.myRole}
              meta={t('workspaces.openBoards')}
              onOpen={() =>
                void navigate(generatePath(routes.workspaceBoards, { workspaceId: workspace.id }))
              }
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section className="max-w-280 gap-8 sm:gap-16 mx-auto grid">
      <div className="gap-4 flex flex-wrap items-start justify-between">
        <div className="gap-2 grid">
          <h1 className="text-page sm:text-display font-semibold">{t('workspaces.title')}</h1>
          <p className="text-subhead text-muted-foreground">{t('workspaces.description')}</p>
        </div>
        <CreateWorkspaceDialog key={userId} userId={userId} />
      </div>
      <div className="bg-card border-border min-h-86 rounded-lg p-4 sm:p-6 flex flex-col justify-center border">
        {content}
      </div>
    </section>
  )
}
