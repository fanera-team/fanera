import { cva } from 'class-variance-authority'
import type { ReactNode } from 'react'
import { Icon } from '@/shared/components/ui'
import { cn, hasRenderableContent } from '@/shared/lib/utils'

const boardRowVariants = cva(
  'bg-card flex w-full items-center text-left transition-colors hover:bg-muted/40 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none',
  {
    variants: {
      variant: {
        base: 'border-border h-19 rounded-md pl-3.5 pr-5.25 border focus-visible:border-ring focus-visible:ring-offset-background focus-visible:ring-offset-2',
        catalog:
          'min-h-24 gap-3 px-4 py-4 focus-visible:ring-inset sm:min-h-32.25 sm:gap-6 sm:px-6',
      },
    },
    defaultVariants: { variant: 'base' },
  },
)

export interface BoardRowProps {
  title: string
  meta?: ReactNode
  people?: ReactNode
  owner?: ReactNode
  preview?: ReactNode
  variant?: 'base' | 'catalog'
  onOpen: () => void
  className?: string
}

export function BoardRow({
  title,
  meta,
  people,
  owner,
  preview,
  variant = 'base',
  onOpen,
  className,
}: BoardRowProps) {
  const isCatalog = variant === 'catalog'

  return (
    <button
      type="button"
      data-slot="board-row"
      onClick={onOpen}
      className={cn(boardRowVariants({ variant }), className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative shrink-0 overflow-hidden',
          isCatalog
            ? 'bg-canvas border-border h-12 w-17.5 sm:h-17.5 sm:w-27.5 rounded-[5px] border'
            : 'bg-muted h-12 w-17.5 rounded-sm',
        )}
      >
        {preview !== undefined ? (
          preview
        ) : isCatalog ? (
          <>
            <span className="bg-border absolute top-[20%] left-[14%] h-[35%] w-[28%]" />
            <span className="bg-muted absolute top-[49%] left-[56%] h-[32%] w-[24%]" />
          </>
        ) : (
          <span className="bg-sticky-yellow top-3.25 left-5 h-5.25 w-5.5 rounded-xs absolute" />
        )}
      </span>

      <span className={cn('min-w-0 gap-1.5 flex flex-1 flex-col', !isCatalog && 'ml-4')}>
        <span
          className={cn(
            'text-foreground truncate',
            isCatalog
              ? 'text-subhead sm:text-[19px]/6 font-medium'
              : 'leading-5 font-semibold text-[15px]',
          )}
        >
          {title}
        </span>
        {hasRenderableContent(meta) ? (
          <span
            className={cn(
              'text-muted-foreground leading-4 truncate',
              isCatalog ? 'text-[13px]' : 'text-xs',
            )}
          >
            {meta}
          </span>
        ) : null}
      </span>

      {hasRenderableContent(owner) && (
        <span
          className={cn(
            'min-w-0 max-w-42.5 text-body sm:w-[18%] w-1/4 overflow-hidden',
            !isCatalog && 'xl:mr-[18%]',
          )}
        >
          {owner}
        </span>
      )}
      {hasRenderableContent(people) ? (
        <span className="text-muted-foreground ml-2.5 w-37.5 text-xs leading-4 shrink-0 truncate">
          {people}
        </span>
      ) : null}

      {!isCatalog && (
        <Icon
          name="arrow-right"
          size="m"
          strokeWidth={1.8}
          className="text-primary ml-5 shrink-0"
        />
      )}
    </button>
  )
}
