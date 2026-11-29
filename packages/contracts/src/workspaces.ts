import { z } from 'zod'
import { uuidSchema } from './identifiers.js'
import { roleSchema } from './role.js'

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
