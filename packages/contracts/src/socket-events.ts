import { z } from 'zod'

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
  docUpdate: 'doc:update',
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
 * Коды ошибок в ack, которые использует шлюз #69.
 * Остальные (`RATE_LIMITED`, `TOO_LARGE`, `ELEMENT_LIMIT`, ...) добавят задачи,
 * которые начнут их возвращать.
 */
export const socketErrorCodeSchema = z.enum(['FORBIDDEN', 'INVALID_UPDATE'])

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
 * Ответ на `doc:update`. `n` есть и у отказа: номер «всё, что сейчас в памяти»
 * нужен клиенту, чтобы продолжить с правильного места.
 */
export const docUpdateAckSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), n: z.int().min(0) }),
  socketFailureAckSchema.extend({ n: z.int().min(0).optional() }),
])

export type DocUpdateAck = z.infer<typeof docUpdateAckSchema>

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

  [COLLAB_EVENTS.docUpdate]: (
    payload: DocUpdatePayload,
    ack: (response: DocUpdateAck) => void,
  ) => void
}

/** События сервер → клиент. */
export interface ServerToClientEvents {
  [COLLAB_EVENTS.docUpdate]: (payload: DocUpdatePayload) => void
}

export type ClientToServerEventName = keyof ClientToServerEvents

export type ServerToClientEventName = keyof ServerToClientEvents
