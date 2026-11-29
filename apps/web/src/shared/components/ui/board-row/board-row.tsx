import type { ReactNode } from 'react'
import { cn } from '@/shared/lib/utils'
import { Icon } from '../icon/icon'

export interface BoardRowProps {
  title: string
  meta?: ReactNode
  people?: ReactNode
  preview?: ReactNode
  onOpen: () => void
  className?: string
}

export function BoardRow({ title, meta, people, preview, onOpen, className }: BoardRowProps) {
  return (
    <button
      type="button"
      data-slot="board-row"
      onClick={onOpen}
      className={cn(
        'border-border bg-card h-19 rounded-md pl-3.5 pr-5.25 flex w-full items-center border text-left transition-colors',
        'hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-ring focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
        'motion-reduce:transition-none',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="bg-muted h-12 w-17.5 rounded-sm relative shrink-0 overflow-hidden"
      >
        {preview === undefined ? (
          <span className="bg-sticky-yellow top-3.25 left-5 h-5.25 w-5.5 rounded-xs absolute" />
        ) : (
          preview
        )}
      </span>

      <span className="ml-4 min-w-0 gap-1.5 flex flex-1 flex-col">
        <span className="text-foreground leading-5 font-semibold truncate text-[15px]">
          {title}
        </span>
        {meta !== null && meta !== undefined && meta !== false && meta !== '' ? (
          <span className="text-muted-foreground text-xs leading-4 truncate">{meta}</span>
        ) : null}
      </span>

      {people !== null && people !== undefined && people !== false && people !== '' ? (
        <span className="text-muted-foreground ml-2.5 w-37.5 text-xs leading-4 shrink-0 truncate">
          {people}
        </span>
      ) : null}

      <Icon name="arrow-right" size="m" strokeWidth={1.8} className="text-primary ml-5 shrink-0" />
    </button>
  )
}
