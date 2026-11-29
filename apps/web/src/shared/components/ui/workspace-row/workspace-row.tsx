import type { Role } from '@fanera/contracts'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/shared/lib/utils'
import { Icon } from '../icon/icon'

export interface WorkspaceRowProps {
  name: string
  role: Role
  meta?: ReactNode
  initial?: string
  onOpen: () => void
  className?: string
}

function getInitial(name: string, initial?: string) {
  const value = initial?.trim() || name.trim()
  return Array.from(value)[0]?.toLocaleUpperCase() ?? '?'
}

export function WorkspaceRow({ name, role, meta, initial, onOpen, className }: WorkspaceRowProps) {
  const { t } = useTranslation('ui')

  return (
    <button
      type="button"
      data-slot="workspace-row"
      data-role={role}
      onClick={onOpen}
      className={cn(
        'border-border bg-card h-19 rounded-md pl-3.5 pr-4.25 flex w-full items-center border text-left transition-colors',
        'hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-ring focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
        'motion-reduce:transition-none',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="bg-muted size-10 flex shrink-0 items-center justify-center rounded-[6px]"
      >
        <span className="text-accent-foreground text-sm font-semibold">
          {getInitial(name, initial)}
        </span>
      </span>

      <span className="ml-3.5 min-w-0 gap-1.5 flex flex-1 flex-col">
        <span className="text-foreground leading-5 font-semibold truncate text-[15px]">{name}</span>
        {meta !== null && meta !== undefined && meta !== false && meta !== '' ? (
          <span className="text-muted-foreground text-xs leading-4 truncate">{meta}</span>
        ) : null}
      </span>

      <span className="text-muted-foreground ml-3 w-25 text-xs leading-4 shrink-0 truncate">
        {t(`roles.${role}`)}
      </span>

      <Icon name="arrow-right" size="m" strokeWidth={1.8} className="text-primary ml-3 shrink-0" />
    </button>
  )
}
