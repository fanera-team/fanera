import * as Y from 'yjs'
import { COLLAB_ORIGINS } from './origins'

/**
 * Вычисляет вектор состояния (state vector) для документа и кодирует его в бинарный формат (Uint8Array).
 * Вектор состояния — это компактное представление локального состояния документа
 */
export function createSyncStep1(doc: Y.Doc) {
  return Y.encodeStateVector(doc)
}

/**
 * Обрабатывает ответ сервера на первый шаг синхронизации: применяет полученное
 * состояние документа с источником изменений `remote`, а затем возвращает update
 * с изменениями локального документа, отсутствующими у сервера по его state vector.
 */
export function applySyncStep1Response(
  doc: Y.Doc,
  // response.stateVector = ack.stateVector - состояние документа на сервере
  response: { update: Uint8Array; stateVector: Uint8Array },
) {
  // применяем изменения
  applyOriginUpdate(doc, response.update, COLLAB_ORIGINS.remote)

  // возвращаем только недостающие изменения
  return Y.encodeStateAsUpdate(doc, response.stateVector)
}

// метод обёртка
export function applyOriginUpdate(doc: Y.Doc, update: Uint8Array, origin: string) {
  return Y.applyUpdate(doc, update, origin)
}

/** Объединение нескольких Yjs-update в один бинарный пакет */
export function mergeClientUpdates(updates: Uint8Array[]) {
  return Y.mergeUpdates(updates)
}
