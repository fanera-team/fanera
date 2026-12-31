import { useTranslation } from 'react-i18next'
import { Button, Spinner } from '@/shared/components/ui'
import type { ShareLinkListItem, ShareLinkListState } from '../model/share-board'

export function ShareLinkList({
  created,
  links,
  busy,
  onRevoke,
}: {
  created: boolean
  links: ShareLinkListState
  busy: boolean
  onRevoke: (id: string) => void
}) {
  const { t, i18n } = useTranslation('ui')
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' })

  function describeLink(link: ShareLinkListItem) {
    return t('shareBoard.linkDetails', {
      role: t(`roles.${link.role}`),
      created: date.format(link.createdAt),
      expiration: link.expiresAt
        ? t('shareBoard.expiresOn', { date: date.format(link.expiresAt) })
        : t('shareBoard.noExpiration'),
    })
  }

  return (
    <section className="gap-3 grid">
      <h2 className="text-body font-bold">
        {t(created ? 'shareBoard.activeLinks' : 'shareBoard.invitations')}
      </h2>
      {links.status === 'loading' && <Spinner label={t('shareBoard.linksLoading')} />}
      {links.status === 'error' && (
        <div className="gap-2 flex flex-wrap items-center justify-between">
          <p role="alert" className="text-destructive text-body">
            {t('shareBoard.linksError')}
          </p>
          <Button type="button" variant="outline" size="s" disabled={busy} onClick={links.onRetry}>
            {t('auth.retry')}
          </Button>
        </div>
      )}
      {links.status === 'ready' &&
        (links.items.length === 0 ? (
          <p className="text-caption text-muted-foreground">{t('shareBoard.noLinks')}</p>
        ) : (
          <>
            <ul className="gap-3 grid">
              {links.items.map((link) => {
                const description = describeLink(link)
                return (
                  <li key={link.id} className="gap-3 flex flex-wrap items-center justify-between">
                    <span className="text-caption min-w-0 flex-1 wrap-anywhere">{description}</span>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={busy}
                      aria-label={t('shareBoard.revokeLabel', { description })}
                      onClick={() => onRevoke(link.id)}
                    >
                      {t('shareBoard.revoke')}
                    </Button>
                  </li>
                )
              })}
            </ul>
            <p className="text-caption text-muted-foreground">
              {t(created ? 'shareBoard.revokeDescription' : 'shareBoard.oldUrlUnavailable')}
            </p>
          </>
        ))}
    </section>
  )
}
