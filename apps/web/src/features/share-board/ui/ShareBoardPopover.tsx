import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Avatar,
  Button,
  ConfirmDialog,
  Input,
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
  toast,
} from '@/shared/components/ui'
import { getRequestErrorMessage } from '@/shared/lib/request-error-message'
import type {
  CreatedShareLink,
  ShareBoardPopoverProps,
  ShareLinkFormValues,
  ShareLinkManagement,
} from '../model/share-board'
import { ShareLinkForm } from './ShareLinkForm'
import { ShareLinkList } from './ShareLinkList'

type Operation = 'create' | 'copy' | 'revoke'

export function ShareBoardPopover(props: ShareBoardPopoverProps) {
  return <ScopedShareBoardPopover key={JSON.stringify([props.boardId, props.userId])} {...props} />
}

function ScopedShareBoardPopover(props: ShareBoardPopoverProps) {
  const { t } = useTranslation('ui')
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<Operation | null>(null)
  const operationInFlight = useRef(false)
  const titleRef = useRef<HTMLHeadingElement>(null)

  async function runOperation(operation: Operation, run: () => Promise<void>) {
    if (operationInFlight.current) return
    operationInFlight.current = true
    setPending(operation)
    try {
      await run()
    } finally {
      operationInFlight.current = false
      setPending(null)
    }
  }

  const presence = <Presence participants={props.participants} showRoles={props.role === 'owner'} />

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" />}>{t('shareBoard.title')}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        initialFocus={titleRef}
        className="gap-5 p-4 sm:p-7 max-h-[min(var(--available-height),calc(100dvh-5rem))] w-[min(536px,calc(100vw-16px))] overflow-y-auto"
      >
        {open &&
          (props.role === 'owner' ? (
            <OwnerPanel
              {...props.linkManagement}
              pending={pending}
              runOperation={runOperation}
              titleRef={titleRef}
            >
              {presence}
            </OwnerPanel>
          ) : (
            <>
              <PanelTitle titleRef={titleRef}>{t('shareBoard.title')}</PanelTitle>
              {presence}
              <p className="text-caption text-muted-foreground">{t('shareBoard.presenceOnly')}</p>
            </>
          ))}
      </PopoverContent>
    </Popover>
  )
}

function PanelTitle({
  titleRef,
  children,
}: {
  titleRef: RefObject<HTMLHeadingElement | null>
  children: ReactNode
}) {
  return (
    <PopoverTitle
      ref={titleRef}
      tabIndex={-1}
      className="text-section border-border pb-3 border-b outline-none"
    >
      {children}
    </PopoverTitle>
  )
}

function Presence({
  participants,
  showRoles,
}: {
  participants: ShareBoardPopoverProps['participants']
  showRoles: boolean
}) {
  const { t } = useTranslation('ui')
  return (
    <section>
      <h2 className="text-body font-bold">
        {t('shareBoard.presentCount', { count: participants.length })}
      </h2>
      {participants.length === 0 ? (
        <p className="text-caption text-muted-foreground mt-3">{t('shareBoard.nobodyPresent')}</p>
      ) : (
        <ul className="divide-border border-border divide-y border-b">
          {participants.map(({ userId, name, role }) => (
            <li key={userId} className="gap-3 py-2.5 flex items-center">
              <Avatar name={name} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold wrap-anywhere">{name}</p>
                <p className="text-caption text-muted-foreground">{t('shareBoard.onBoard')}</p>
              </div>
              {showRoles && (
                <span className="text-caption text-muted-foreground">{t(`roles.${role}`)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function focusElement(element: HTMLElement | null) {
  element?.focus()
}

function OwnerPanel({
  children,
  links,
  onCreateLink,
  onRevokeLink,
  pending,
  runOperation,
  titleRef,
}: ShareLinkManagement & {
  children: ReactNode
  pending: Operation | null
  runOperation: (operation: Operation, run: () => Promise<void>) => Promise<void>
  titleRef: RefObject<HTMLHeadingElement | null>
}) {
  const { t, i18n } = useTranslation('ui')
  const { t: tErrors } = useTranslation('errors')
  const [created, setCreated] = useState<(Omit<CreatedShareLink, 'url'> & { url?: string }) | null>(
    null,
  )
  const [createError, setCreateError] = useState<string | null>(null)
  const [linkToRevoke, setLinkToRevoke] = useState<string | null>(null)
  const sessionRef = useRef<HTMLDivElement>(null)
  const urlInput = useRef<HTMLInputElement>(null)
  const selectedLink =
    links.status === 'ready' ? links.items.find(({ id }) => id === linkToRevoke) : undefined
  const busy = pending !== null

  function createLink(values: ShareLinkFormValues) {
    if (!sessionRef.current) return
    return runOperation('create', async () => {
      setCreateError(null)
      try {
        const result = await onCreateLink(values)
        if (sessionRef.current) setCreated(result)
      } catch (error) {
        if (sessionRef.current) {
          setCreateError(getRequestErrorMessage(error, tErrors, t('shareBoard.createError')))
        }
      }
    })
  }

  function copyLink() {
    if (!created?.url) return
    const { url, ...metadata } = created
    return runOperation('copy', async () => {
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
        await navigator.clipboard.writeText(url)
        if (!sessionRef.current) return
        setCreated(metadata)
        toast.success(t('shareBoard.copied'))
      } catch {
        if (!sessionRef.current) return
        urlInput.current?.focus()
        urlInput.current?.select()
        toast.error(t('shareBoard.copyError'))
      }
    })
  }

  function revokeLink() {
    if (!selectedLink) return
    const { id } = selectedLink
    return runOperation('revoke', async () => {
      try {
        await onRevokeLink(id)
        if (!sessionRef.current) return
        setCreated((current) => (current?.id === id ? null : current))
      } catch (error) {
        if (sessionRef.current) {
          toast.error(getRequestErrorMessage(error, tErrors, t('shareBoard.revokeError')))
        }
      } finally {
        if (sessionRef.current) {
          setLinkToRevoke(null)
          if (!sessionRef.current.contains(document.activeElement)) titleRef.current?.focus()
        }
      }
    })
  }

  return (
    <div ref={sessionRef} className="gap-5 grid">
      <PanelTitle titleRef={titleRef}>
        {t(created ? 'shareBoard.createdTitle' : 'shareBoard.title')}
      </PanelTitle>
      {created ? (
        <section className="gap-3 border-border pb-5 grid border-b">
          <h2 ref={focusElement} tabIndex={-1} className="text-subhead font-bold outline-none">
            {t('shareBoard.linkReady')}
          </h2>
          {created.url ? (
            <>
              <p className="text-caption text-muted-foreground">{t('shareBoard.urlHint')}</p>
              <Input
                ref={urlInput}
                aria-label={t('shareBoard.createdUrl')}
                className="bg-muted text-ellipsis focus:text-clip"
                value={created.url}
                readOnly
              />
              <Button type="button" loading={pending === 'copy'} disabled={busy} onClick={copyLink}>
                {t('shareBoard.copy')}
              </Button>
            </>
          ) : (
            <p ref={focusElement} tabIndex={-1} className="text-body outline-none">
              {t('shareBoard.copied')}
            </p>
          )}
          <p className="text-caption text-muted-foreground">
            {t('shareBoard.createdDetails', {
              role: t(`roles.${created.role}`),
              expiration: created.expiresAt
                ? t('shareBoard.expiresOn', {
                    date: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                      dateStyle: 'medium',
                    }).format(created.expiresAt),
                  })
                : t('shareBoard.noExpiration'),
            })}
          </p>
        </section>
      ) : (
        children
      )}
      <ShareLinkList created={!!created} links={links} busy={busy} onRevoke={setLinkToRevoke} />
      {!created && (
        <ShareLinkForm
          busy={busy}
          creating={pending === 'create'}
          error={createError}
          onSubmit={createLink}
        />
      )}
      <ConfirmDialog
        open={linkToRevoke !== null && (!!selectedLink || pending === 'revoke')}
        onOpenChange={(open) => {
          if (!open) setLinkToRevoke(null)
        }}
        title={t('shareBoard.confirmRevoke')}
        description={t('shareBoard.revokeDescription')}
        confirmText={t('shareBoard.revoke')}
        loading={pending === 'revoke'}
        onConfirm={revokeLink}
      />
    </div>
  )
}
