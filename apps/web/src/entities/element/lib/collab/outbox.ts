import {
  COLLAB_EVENTS,
  type ClientToServerEvents,
  type DocUpdateAck,
  type ServerToClientEvents,
} from '@fanera/contracts'
import type { Socket } from 'socket.io-client'
import { mergeClientUpdates } from './sync-protocol'

export type CollabSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export function createOutbox(
  socket: CollabSocket,
  options: { onFailure?: (ack: Extract<DocUpdateAck, { ok: false }>) => void } = {},
) {
  const DELAY = 50

  /** Обновления, которые накопились и ждут отправки */
  let pendingUpdates: Uint8Array[] = []
  /** Объединённое обновление, уже отправленное серверу и ещё не подтверждённое ack */
  let inFlightUpdate: Uint8Array | null = null
  /** Отложенный запуск отправки примерно через 50 мс */
  let timer: ReturnType<typeof setTimeout> | null = null

  /** Отправить накопленные данные сразу без ожидания завершения таймера */
  const flush = () => {
    timer = null
    // отправка не начинается если:
    // 1. предыдущее обновление ещё не подтверждено
    // 2. socket не подключён
    // 3. очередь пуста
    if (inFlightUpdate !== null || !socket.connected || pendingUpdates.length === 0) return

    inFlightUpdate = mergeClientUpdates(pendingUpdates)
    pendingUpdates = []

    socket.emit(COLLAB_EVENTS.docUpdate, { update: inFlightUpdate }, (ack) => {
      inFlightUpdate = null

      if (!ack.ok) {
        options.onFailure?.(ack)
        return
      }

      // если ответ успешный и во время отправки накопились новые изменения
      if (pendingUpdates.length > 0) schedule()
    })
  }

  /** Запускает таймер на DELAY мс */
  const schedule = () => {
    // Повторные вызовы не создают новые таймеры
    if (timer !== null) return
    // отправляем обновления по таймеру
    timer = setTimeout(flush, DELAY)
  }

  const handleDisconnect = () => {
    if (inFlightUpdate !== null) {
      // пакет в inFlightUpdate помещается обратно в начало очереди,
      // так как его приоритет выше, чем у новых обновлений
      pendingUpdates.unshift(inFlightUpdate)
      inFlightUpdate = null
    }
  }

  socket.on('disconnect', handleDisconnect)

  return {
    /** Добавить новое обновление в конец очереди и запустить таймер (если до этого он не был запущен) */
    enqueue(update: Uint8Array) {
      pendingUpdates.push(update)
      schedule()
    },
    flush,
    destroy() {
      if (timer !== null) clearTimeout(timer)
      pendingUpdates = []
      inFlightUpdate = null
      socket.off('disconnect', handleDisconnect)
    },
  }
}
