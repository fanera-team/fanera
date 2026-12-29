import {
  COLLAB_EVENTS,
  connectErrorSchema,
  type ConnectError,
  type DocUpdateAck,
  type SyncStep1Ack,
} from '@fanera/contracts'
import { refreshSession } from '@/shared/api'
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
  // чтобы асинхронный refresh не продолжил работу после уничтожения провайдера
  let destroyed = false
  // запрещает бесконечно повторять refresh при повторных ошибках авторизации
  let authRefreshAttempted = false
  // поколение попытки подключения: connect, disconnect и остановка
  // увеличивают его, чтобы незавершённый refresh стал устаревшим
  let connectionGeneration = 0

  /** Отключает Socket.IO и выключает автоматические переподключения  */
  const stopConnection = () => {
    connectionGeneration += 1
    socket.io.reconnection(false)
    socket.disconnect()
  }

  const handleConnect = () => {
    authRefreshAttempted = false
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
    // если формат ошибки сервера не распознан
    if (!parsed.success) {
      options.onConnectError?.(error)
      return
    }

    // вместо мгновенного отказа при UNAUTHORIZED
    // клиент один раз обновляет сессию и переподключается
    if (parsed.data.code === 'UNAUTHORIZED' && !authRefreshAttempted) {
      authRefreshAttempted = true
      // запоминаем поколение попытки: если до завершения refresh произойдёт
      // явный disconnect или новый connect, его продолжение устареет
      const generation = connectionGeneration
      void refreshSession()
        .then((session) => {
          if (destroyed || generation !== connectionGeneration) return
          if (session !== null) {
            socket.connect()
            return
          }
          stopConnection()
          options.onConnectError?.(parsed.data)
        })
        .catch(() => {
          if (destroyed || generation !== connectionGeneration) return
          stopConnection()
          options.onConnectError?.(parsed.data)
        })
      return
    }

    // если refresh не помог или provider разрушен,
    // соединение корректно останавливается
    options.onConnectError?.(parsed.data)
    stopConnection()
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

  return {
    doc,
    socket,
    undoManager,
    connect() {
      if (destroyed) return
      connectionGeneration += 1
      authRefreshAttempted = false
      socket.connect()
    },
    disconnect() {
      connectionGeneration += 1
      socket.disconnect()
    },
    destroy() {
      if (destroyed) return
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
