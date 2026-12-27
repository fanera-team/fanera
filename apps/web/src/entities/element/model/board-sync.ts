import {
  COLLAB_EVENTS,
  connectErrorSchema,
  type ConnectError,
  type DocUpdateAck,
  type SyncStep1Ack,
} from '@fanera/contracts'
import * as Y from 'yjs'
import { createCollabSocket } from '../api/collab/create-collab-socket'
import { createOutbox } from '../lib/collab/outbox'
import {
  applyOriginUpdate,
  applySyncStep1Response,
  createSyncStep1,
} from '../lib/collab/sync-protocol'
import { COLLAB_ORIGINS } from '../lib/collab/origins'

export type BoardCollabProvider = {
  doc: Y.Doc
  socket: ReturnType<typeof createCollabSocket>
  undoManager: Y.UndoManager
  connect(): void
  disconnect(): void
  destroy(): void
}

export type BoardCollabProviderOptions = {
  onConnectError?: (error: ConnectError | Error) => void
  onDocUpdateFailure?: (ack: Extract<DocUpdateAck, { ok: false }>) => void
  onSyncStep1Failure?: (ack: Extract<SyncStep1Ack, { ok: false }>) => void
}

export function createBoardCollabProvider(
  boardId: string,
  doc: Y.Doc,
  options: BoardCollabProviderOptions = {},
): BoardCollabProvider {
  const socket = createCollabSocket(boardId)
  // объект истории отмены и повтора
  // следит за транзакциями документа;
  // собирает изменения, которые пользователь добавил в undo-stack;
  // при undo() создаёт обратные изменения;
  // при redo() применяет отменённое снова
  const undoManager = new Y.UndoManager(doc, { trackedOrigins: new Set([COLLAB_ORIGINS.local]) })

  const outbox = createOutbox(socket, { onFailure: options.onDocUpdateFailure })

  const handleConnect = () => {
    // emit отправляеи событие другому участнику соединения (серверу)
    // в данном случае на сервере должен быть слушатель on, чтобы обработать это событие
    // сервер возвращает ack
    socket.emit(
      COLLAB_EVENTS.syncStep1,
      // что эмитим на сервер
      { stateVector: createSyncStep1(doc) },
      // колбэк обработчик ответа сервера на sync:step1
      (ack: SyncStep1Ack) => {
        // обработка отказа
        if ('ok' in ack) {
          options.onSyncStep1Failure?.(ack)
          return
        }

        // клиент применяет данные сервера
        // и вычислет собственные правки, которых нет на сервере
        const diff = applySyncStep1Response(doc, ack)

        // если данные весят больше 2 байт, кладём их в outbox (очередь)
        if (diff.length > 2) outbox.enqueue(diff)

        // отправляем данные на сервер сразу
        outbox.flush()
      },
    )
  }

  const handleDocUpdate = ({ update }: { update: Uint8Array }) => {
    applyOriginUpdate(doc, update, COLLAB_ORIGINS.remote)
  }

  const handleConnectError = (error: Error & { data?: unknown }) => {
    const parsed = connectErrorSchema.safeParse(error.data)
    if (parsed.success) {
      options.onConnectError?.(parsed.data)
      if (parsed.data.code === 'FORBIDDEN' || parsed.data.code === 'NOT_FOUND') {
        socket.io.opts.reconnection = false
        socket.disconnect()
      }
      return
    }

    options.onConnectError?.(error)
  }

  const handleDocUpdateOrigin = (update: Uint8Array, origin: unknown) => {
    // doc.on('update', ...) вызывается при любом изменении документа,
    // включая то, что пришло с сервера.
    // Поэтому отправляем на сервер ТОЛЬКО ЛОКАЛЬНЫЕ изменения
    if (origin === COLLAB_ORIGINS.local || origin === undoManager) outbox.enqueue(update)
  }

  // добавляем слушатели
  socket.on('connect', handleConnect)
  socket.on(COLLAB_EVENTS.docUpdate, handleDocUpdate)
  socket.on('connect_error', handleConnectError)
  doc.on('update', handleDocUpdateOrigin)

  let destroyed = false

  return {
    doc,
    socket,
    undoManager,
    connect() {
      if (destroyed) return
      socket.connect()
    },
    disconnect() {
      socket.disconnect()
    },
    destroy() {
      destroyed = true
      socket.disconnect()
      // удаляем слушатели
      socket.off('connect', handleConnect)
      socket.off(COLLAB_EVENTS.docUpdate, handleDocUpdate)
      socket.off('connect_error', handleConnectError)
      doc.off('update', handleDocUpdateOrigin)

      outbox.destroy()
      undoManager.destroy()
    },
  }
}
