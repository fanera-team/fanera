import { z } from 'zod'
import { uuidSchema } from './identifiers.js'

/** Публичные данные пользователя. Если аватарки нет, avatarUrl равен null. */
export const userPublicSchema = z
  .object({
    id: uuidSchema,
    name: z.string(),
    avatarUrl: z.url().nullable(),
  })
  .meta({ id: 'UserPublic' })

export type UserPublic = z.infer<typeof userPublicSchema>

/** Профиль текущего пользователя — ответ GET /me. */
export const meSchema = userPublicSchema
  .extend({
    email: z.email(),
  })
  .meta({ id: 'Me' })

export type Me = z.infer<typeof meSchema>

/**
 * Тело PATCH /me. Пока меняется только имя: avatarFileId, locale и
 * notificationSettings из rest_api.yml ещё нет в базе.
 * strictObject отклоняет лишние поля (email, id) ошибкой 422, а не молча их отбрасывает.
 */
export const updateMeBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional().meta({
    description:
      'Пробелы по краям обрезаются перед проверкой длины; ограничения 1–100 применяются к обрезанному значению.',
  }),
})

export type UpdateMeBody = z.infer<typeof updateMeBodySchema>
