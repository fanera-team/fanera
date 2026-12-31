import { roleSchema, type Role } from '@fanera/contracts'
import { z } from 'zod'

export const shareLinkRoleSchema = roleSchema.exclude(['owner'])
export const shareLinkFormSchema = z.object({
  role: shareLinkRoleSchema,
  expirationDate: z
    .union([z.literal(''), z.iso.date()])
    .refine((value) => !value || new Date(`${value}T23:59:59.999`).getTime() >= Date.now()),
})

export type ShareLinkFormValues = z.infer<typeof shareLinkFormSchema>

export interface ShareLinkListItem {
  id: string
  role: z.infer<typeof shareLinkRoleSchema>
  createdAt: Date
  expiresAt: Date | null
}

export type CreatedShareLink = Pick<ShareLinkListItem, 'id' | 'role' | 'expiresAt'> & {
  url: string
}

export type ShareLinkListState =
  | { status: 'loading' }
  | { status: 'error'; onRetry: () => void }
  | { status: 'ready'; items: readonly ShareLinkListItem[] }

interface ShareBoardContext {
  boardId: string
  userId: string
  participants: readonly { userId: string; name: string; role: Role }[]
}

export interface ShareLinkManagement {
  links: ShareLinkListState
  onCreateLink: (values: ShareLinkFormValues) => Promise<CreatedShareLink>
  onRevokeLink: (linkId: string) => Promise<void>
}

export type ShareBoardPopoverProps = ShareBoardContext &
  (
    | { role: 'owner'; linkManagement: ShareLinkManagement }
    | { role: Exclude<Role, 'owner'>; linkManagement?: never }
  )
