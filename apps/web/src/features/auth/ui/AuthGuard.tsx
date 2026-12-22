import type { UserPublic } from '@fanera/contracts'
import { Navigate, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'
import { useCurrentUser } from '@/entities/user'

export interface AuthOutletContext {
  user: UserPublic
}

function SessionCheckError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('ui')
  return (
    <div role="alert">
      <p>{t('auth.sessionCheckFailed')}</p>
      <Button onClick={onRetry}>{t('auth.retry')}</Button>
    </div>
  )
}

export function AuthGuard() {
  const { t } = useTranslation('ui')
  const auth = useCurrentUser()
  if (auth.isPending) return <p role="status">{t('auth.loading')}</p>
  if (auth.isError) return <SessionCheckError onRetry={() => void auth.refetch()} />
  if (!auth.data) return <Navigate to={routes.login} replace />
  return <Outlet context={{ user: auth.data } satisfies AuthOutletContext} />
}

export function GuestGuard() {
  const { t } = useTranslation('ui')
  const auth = useCurrentUser()
  if (auth.isPending) return <p role="status">{t('auth.loading')}</p>
  if (auth.isError) return <SessionCheckError onRetry={() => void auth.refetch()} />
  if (auth.data) return <Navigate to={routes.workspaces} replace />
  return <Outlet />
}
