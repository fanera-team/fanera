import { cva } from 'class-variance-authority'
import { useTranslation } from 'react-i18next'
import { cn } from '@/shared/lib/utils'

export type SaveStatusState = 'saved' | 'saving' | 'offline' | 'error'

const badgeVariants = cva(
  'inline-flex h-[30px] min-w-[140px] items-center gap-2 rounded-full px-3 font-normal text-[13px] leading-none whitespace-nowrap text-foreground',
  {
    variants: {
      state: {
        saved: 'bg-status-success-surface',
        saving: 'bg-status-progress-surface',
        offline: 'bg-status-error-surface',
        error: 'bg-status-error-surface',
      },
    },
    defaultVariants: { state: 'saved' },
  },
)

const dotColors: Record<SaveStatusState, string> = {
  saved: 'bg-success',
  saving: 'bg-primary',
  offline: 'bg-destructive',
  error: 'bg-destructive',
}

export interface SaveStatusBadgeProps {
  state: SaveStatusState
  className?: string
}

export function SaveStatusBadge({ state, className }: SaveStatusBadgeProps) {
  const { t } = useTranslation('ui')

  return (
    <span
      role="status"
      data-slot="save-status-badge"
      className={cn(badgeVariants({ state }), className)}
    >
      <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', dotColors[state])} />
      <span>{t(`board.saveStatus.${state}`)}</span>
    </span>
  )
}
