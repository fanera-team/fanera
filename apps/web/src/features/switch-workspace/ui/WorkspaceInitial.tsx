import { Icon } from '@/shared/components/ui'
import { getInitial } from '@/shared/lib/utils'

export function WorkspaceInitial({ name }: { name?: string }) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted size-8 flex shrink-0 items-center justify-center rounded-[6px]"
    >
      {name ? (
        <span className="text-accent-foreground text-sm font-semibold">{getInitial(name)}</span>
      ) : (
        <Icon name="users" size="s" className="text-accent-foreground" />
      )}
    </span>
  )
}
