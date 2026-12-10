import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { generatePath, useNavigate } from 'react-router'
import { workspaceListOptions } from '@/entities/workspace'
import { Button, WorkspaceRow } from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'

function WorkspacesLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label}>
      <div aria-hidden="true" className="gap-3 motion-safe:animate-pulse grid">
        {[0, 1, 2].map((row) => (
          <div key={row} className="h-19 gap-3.5 px-3.5 flex items-center">
            <div className="bg-muted size-10 rounded-md shrink-0" />
            <div className="min-w-0 gap-2 grid flex-1">
              <div className="bg-border h-3.5 w-36 rounded-sm max-w-full" />
              <div className="bg-muted h-2.5 w-24 rounded-sm max-w-full" />
            </div>
            <div className="bg-muted h-2.5 w-16 rounded-sm shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}

interface CatalogMessageProps {
  title: string
  description: string
  role: 'status' | 'alert'
  children?: ReactNode
}

function CatalogMessage({ title, description, role, children }: CatalogMessageProps) {
  return (
    <div className="min-h-74 gap-4 px-4 py-8 flex flex-col items-center justify-center text-center">
      <div role={role} className="gap-2 grid">
        <h2 className="text-subhead font-semibold">{title}</h2>
        <p className="text-body text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}

export function WorkspacesCatalog({ userId }: { userId: string }) {
  const { t } = useTranslation('ui')
  const navigate = useNavigate()
  const { data, isPending, refetch } = useQuery(workspaceListOptions(userId))

  let content: ReactNode
  if (isPending) {
    content = <WorkspacesLoading label={t('workspaces.loading')} />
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
      <div className="gap-2 grid">
        <h1 className="text-page sm:text-display font-semibold">{t('workspaces.title')}</h1>
        <p className="text-subhead text-muted-foreground">{t('workspaces.description')}</p>
      </div>
      <div className="bg-card border-border min-h-86 rounded-lg p-4 sm:p-6 flex flex-col justify-center border">
        {content}
      </div>
    </section>
  )
}
