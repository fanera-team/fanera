import { z } from 'zod'
import { uuidSchema } from './identifiers.js'
import { roleSchema } from './role.js'
import { userPublicSchema } from './users.js'

export const workspaceSchema = z
  .object({
    id: uuidSchema,
    name: z.string(),
    myRole: roleSchema,
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Workspace' })

export type Workspace = z.infer<typeof workspaceSchema>

export const workspaceListSchema = z.object({
  items: z.array(workspaceSchema),
})

export type WorkspaceList = z.infer<typeof workspaceListSchema>

export const createWorkspaceBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(100).meta({
    description:
      'Пробелы по краям обрезаются перед проверкой длины; ограничения 1–100 применяются к обрезанному значению.',
  }),
})

export type CreateWorkspaceBody = z.infer<typeof createWorkspaceBodySchema>

export const workspaceMemberSchema = z
  .strictObject({
    user: userPublicSchema,
    role: roleSchema,
    source: z
      .enum(['workspace', 'board', 'link'])
      .meta({ description: 'Откуда взялась итоговая роль' }),
  })
  .meta({ id: 'Member' })

export type WorkspaceMember = z.infer<typeof workspaceMemberSchema>

export const workspaceMemberListSchema = z.strictObject({
  items: z.array(workspaceMemberSchema),
})

export type WorkspaceMemberList = z.infer<typeof workspaceMemberListSchema>

export const updateMemberRoleSchema = z.strictObject({ role: roleSchema })

export type UpdateMemberRole = z.infer<typeof updateMemberRoleSchema>

// Тело POST /workspaces/{workspaceId}/members. Ручки пока нет в rest_api.yml:
// по Р-47 контракт согласуется отдельным PR с фронтом до мержа реализации.
export const addWorkspaceMemberBodySchema = z.strictObject({
  userId: uuidSchema,
  role: roleSchema,
})
export type AddWorkspaceMemberBody = z.infer<typeof addWorkspaceMemberBodySchema>
