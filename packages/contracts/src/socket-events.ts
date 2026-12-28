import { z } from 'zod'
import { uuidSchema } from './identifiers.js'
import { roleSchema } from './role.js'

/**
 * Контракт событий socket.io для namespace `/collab`.
 * Протокол описан в docs/system-design/api/websocket.md; схемы здесь —
 * источник истины для payload и форм ack.
 */

/** Namespace и HTTP-путь socket.io — часть транспорта, общая для сервера и клиента. */
export const COLLAB_SOCKET_NAMESPACE = '/collab'
export const COLLAB_SOCKET_PATH = '/collab/socket.io'

/** Имена событий namespace `/collab` — общие для сервера и клиента. */
export const COLLAB_EVENTS = {
  syncStep1: 'sync:step1',
  syncChunk: 'sync:chunk',
  docUpdate: 'doc:update',
  awarenessUpdate: 'awareness:update',
  presenceSnapshot: 'presence:snapshot',
} as const

/**
 * Бинарные данные Yjs.
 */
const bytesSchema = z
  .custom<Uint8Array | ArrayBuffer>(
    (value) => value instanceof Uint8Array || value instanceof ArrayBuffer,
  )
  .transform((value) => (value instanceof Uint8Array ? value : new Uint8Array(value)))

/**
 * Коды ошибок в ack, которые возвращают реализованные события.
 * `INVALID_ELEMENT`, `BOARD_READ_ONLY` и лимиты комнаты добавят задачи,
 * которые начнут их возвращать (#92, #93, #71, T2-22).
 */
export const socketErrorCodeSchema = z.enum([
  'FORBIDDEN',
  'RATE_LIMITED',
  'TOO_LARGE',
  'ELEMENT_LIMIT',
  'INVALID_UPDATE',
  'TRANSFER_EXPIRED',
])

export type SocketErrorCode = z.infer<typeof socketErrorCodeSchema>

/** Общий отказ события в ack: форма одна для всех событий, код — из контракта. */
export const socketFailureAckSchema = z.object({
  ok: z.literal(false),
  code: socketErrorCodeSchema,
})

export type SocketFailureAck = z.infer<typeof socketFailureAckSchema>

/**
 * Коды `connect_error` при handshake.
 * `BOARD_FULL` и `BOARD_NOT_READY` добавятся вместе с лимитами комнаты (T2-22),
 * `UPGRADE_REQUIRED` — вместе с версией протокола (T2-17).
 * Непредвиденная ошибка handshake приходит без `data`: ожидаемый отказ
 * всегда несёт `code`, поэтому клиент обрабатывает оба случая.
 */
export const connectErrorCodeSchema = z.enum([
  'UNAUTHORIZED',
  'INVALID_REQUEST',
  'FORBIDDEN',
  'NOT_FOUND',
])

export type ConnectErrorCode = z.infer<typeof connectErrorCodeSchema>

/** Данные ошибки подключения: socket.io отдаёт их в `connect_error.data`. */
export const connectErrorSchema = z.object({ code: connectErrorCodeSchema })

export type ConnectError = z.infer<typeof connectErrorSchema>

// --- Клиент → сервер: payload ---

export const syncStep1PayloadSchema = z.object({ stateVector: bytesSchema })

export type SyncStep1Payload = z.infer<typeof syncStep1PayloadSchema>

export const docUpdatePayloadSchema = z.object({ update: bytesSchema })

export type DocUpdatePayload = z.infer<typeof docUpdatePayloadSchema>

export const syncChunkPayloadSchema = z
  .object({
    transferId: uuidSchema,
    index: z.int().min(0),
    total: z.int().min(1),
    bytes: bytesSchema,
  })
  .refine((payload) => payload.index < payload.total, {
    message: 'index must be less than total',
    path: ['index'],
  })

export type SyncChunkPayload = z.infer<typeof syncChunkPayloadSchema>

export const awarenessUpdatePayloadSchema = z.object({ update: bytesSchema })

export type AwarenessUpdatePayload = z.infer<typeof awarenessUpdatePayloadSchema>

// --- Клиент → сервер: ack ---

/** Успешный ответ на `sync:step1`: дифф клиенту, state vector сервера и номер `n`. */
export const syncStep1SuccessSchema = z.object({
  update: bytesSchema,
  stateVector: bytesSchema,
  n: z.int().min(0),
})

export type SyncStep1Success = z.infer<typeof syncStep1SuccessSchema>

/**
 * Ответ на `sync:step1`. Отказ — битый state vector: сервер не применяет
 * такой запрос и не рвёт соединение.
 */
export const syncStep1AckSchema = z.union([syncStep1SuccessSchema, socketFailureAckSchema])

export type SyncStep1Ack = z.infer<typeof syncStep1AckSchema>

/**
 * Успешный ответ на `doc:update`. `warning` — мягкий лимит элементов:
 * правка применена, но на доске больше 10 000 элементов (deep-dive §10).
 */
export const docUpdateSuccessSchema = z.object({
  ok: z.literal(true),
  n: z.int().min(0),
  warning: z.literal('ELEMENT_LIMIT').optional(),
})

export type DocUpdateSuccess = z.infer<typeof docUpdateSuccessSchema>

/**
 * Отказ на `doc:update` / последний `sync:chunk`. `n` есть и у отказа:
 * номер «всё, что сейчас в памяти» нужен клиенту, чтобы продолжить с правильного места.
 */
export const docUpdateFailureSchema = socketFailureAckSchema.extend({
  n: z.int().min(0).optional(),
})

export type DocUpdateFailure = z.infer<typeof docUpdateFailureSchema>

/** Ответ на `doc:update`. */
export const docUpdateAckSchema = z.discriminatedUnion('ok', [
  docUpdateSuccessSchema,
  docUpdateFailureSchema,
])

export type DocUpdateAck = z.infer<typeof docUpdateAckSchema>

/** Промежуточный ответ на `sync:chunk`: индекс следующего ожидаемого куска. */
export const syncChunkSuccessSchema = z.object({
  ok: z.literal(true),
  next: z.int().min(0),
})

export type SyncChunkSuccess = z.infer<typeof syncChunkSuccessSchema>

/**
 * Ответ на `sync:chunk`. На последнем куске — форма `doc:update`:
 * `{ ok: true, n }` или отказ с кодом. Клиент знает, что кусок последний,
 * по `index === total - 1`, и различает ответ по полю `next` / `n`.
 */
export const syncChunkAckSchema = z.union([syncChunkSuccessSchema, docUpdateAckSchema])

export type SyncChunkAck = z.infer<typeof syncChunkAckSchema>

// --- Сервер → клиент: payload ---

/** Одно обновление awareness: бинарный update y-protocols и автор по `userId`. */
export const awarenessUpdateItemSchema = z.object({
  update: bytesSchema,
  userId: uuidSchema,
})

export type AwarenessUpdateItem = z.infer<typeof awarenessUpdateItemSchema>

/** `awareness:update` — одно обновление или пачка (для больших комнат). */
export const awarenessUpdateEventSchema = z.union([
  awarenessUpdateItemSchema,
  z.array(awarenessUpdateItemSchema),
])

export type AwarenessUpdateEvent = z.infer<typeof awarenessUpdateEventSchema>

/** Участник в списке присутствующих. Цвет детерминированно выводится из `userId`. */
export const presenceUserSchema = z.object({
  userId: uuidSchema,
  name: z.string(),
  avatarUrl: z.url().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  role: roleSchema,
})

export type PresenceUser = z.infer<typeof presenceUserSchema>

/** Снимок списка присутствующих на доске. */
export const presenceSnapshotSchema = z.object({
  users: z.array(presenceUserSchema),
})

export type PresenceSnapshot = z.infer<typeof presenceSnapshotSchema>

/**
 * События клиент → сервер. Последний параметр — ack.
 * Карта структурно совместима с `Server<ClientToServerEvents, ...>` socket.io,
 * но сам пакет от socket.io не зависит.
 */
export interface ClientToServerEvents {
  [COLLAB_EVENTS.syncStep1]: (
    payload: SyncStep1Payload,
    ack: (response: SyncStep1Ack) => void,
  ) => void

  [COLLAB_EVENTS.syncChunk]: (
    payload: SyncChunkPayload,
    ack: (response: SyncChunkAck) => void,
  ) => void

  [COLLAB_EVENTS.docUpdate]: (
    payload: DocUpdatePayload,
    ack: (response: DocUpdateAck) => void,
  ) => void

  [COLLAB_EVENTS.awarenessUpdate]: (payload: AwarenessUpdatePayload) => void
}

/** События сервер → клиент. */
export interface ServerToClientEvents {
  [COLLAB_EVENTS.docUpdate]: (payload: DocUpdatePayload) => void

  [COLLAB_EVENTS.awarenessUpdate]: (payload: AwarenessUpdateEvent) => void

  [COLLAB_EVENTS.presenceSnapshot]: (payload: PresenceSnapshot) => void
}

export type ClientToServerEventName = keyof ClientToServerEvents

export type ServerToClientEventName = keyof ServerToClientEvents
