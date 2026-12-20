import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { generatePath, Navigate } from 'react-router'
import { workspaceListOptions } from '@/entities/workspace'
import { useAuthQuery } from '@/features/auth'
import { CreateWorkspaceDialog } from '@/features/create-workspace'
import { Button, CatalogMessage, Spinner } from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'

function HomeContent({ userId }: { userId: string }) {
  const { t } = useTranslation('ui')
  const { data, isPending, isFetching, refetch } = useQuery(workspaceListOptions(userId))

  if (!isPending && data && data.items.length > 0) {
    const firstWorkspace = data.items[0]
    return (
      <Navigate
        to={generatePath(routes.workspaceBoards, { workspaceId: firstWorkspace.id })}
        replace
      />
    )
  }

  if (!isPending && data?.items.length === 0) {
    return (
      <CreateWorkspaceDialog key={userId} userId={userId} open dismissible={false} modal={false} />
    )
  }

  return (
    <div className="px-4 py-10 sm:px-8 sm:py-16 xl:py-24">
      <section className="max-w-280 gap-8 sm:gap-16 mx-auto grid">
        <h1 className="text-page sm:text-display font-semibold">{t('workspaces.title')}</h1>
        <div className="bg-card border-border min-h-86 rounded-lg p-4 sm:p-6 flex flex-col justify-center border">
          {isPending ? (
            <Spinner size={32} label={t('workspaces.loading')} className="self-center" />
          ) : (
            <CatalogMessage
              role="alert"
              title={t('workspaces.errorTitle')}
              description={t('workspaces.errorDescription')}
            >
              <Button
                type="button"
                variant="outline"
                loading={isFetching}
                onClick={() => void refetch()}
              >
                {t('workspaces.retry')}
              </Button>
            </CatalogMessage>
          )}
        </div>
      </section>
    </div>
  )
}

export function HomePage() {
  const { data: user } = useAuthQuery()
  if (!user) return null
  return <HomeContent userId={user.id} />
}
