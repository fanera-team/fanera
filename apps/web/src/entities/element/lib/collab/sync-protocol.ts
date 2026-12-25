import * as Y from 'yjs'

export function createSyncStep1(doc: Y.Doc) {
  // вычисляет вектор состояния (state vector) для документа и кодирует его в бинарный формат (Uint8Array)
  // Вектор состояния — это компактное представление локального состояния документа
  return Y.encodeStateVector(doc)
}

export function applySyncStep1Response(
  doc: Y.Doc,
  response: { update: Uint8Array; stateVector: Uint8Array },
) {
  // применяем изменения
  Y.applyUpdate(doc, response.update, 'remote')

  // возвращаем только недостающие изменения
  return Y.encodeStateAsUpdate(doc, response.stateVector)
}
