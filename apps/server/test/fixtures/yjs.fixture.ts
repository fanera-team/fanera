import * as Y from 'yjs';

/** Применяет бинарный update к новому документу Yjs. */
export function hydrate(update: Uint8Array): Y.Doc {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, update);
  return doc;
}
