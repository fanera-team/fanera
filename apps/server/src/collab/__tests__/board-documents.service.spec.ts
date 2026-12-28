import * as Y from 'yjs';
import { BoardDocumentsService } from '../board-documents.service.js';

function boardUpdate(entries: Record<string, string>): Uint8Array {
  const doc = new Y.Doc();
  for (const [key, value] of Object.entries(entries)) {
    doc.getMap('board').set(key, value);
  }
  return Y.encodeStateAsUpdate(doc);
}

function hydrate(update: Uint8Array): Y.Doc {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, update);
  return doc;
}

describe('BoardDocumentsService', () => {
  it('битый update не меняет документ и номер', () => {
    const service = new BoardDocumentsService();
    const boardId = 'board';
    const valid = boardUpdate({ existing: 'yes' });
    service.applyUpdate(boardId, valid);

    const before = service.syncStep1(boardId, Y.encodeStateVector(new Y.Doc()));

    // Валидные структуры и обрезанный delete set в хвосте.
    const broken = boardUpdate({ k: 'v', k2: '42' }).slice(0, -1);
    expect(() => service.applyUpdate(boardId, broken)).toThrow();

    const after = service.syncStep1(boardId, Y.encodeStateVector(new Y.Doc()));
    expect(after.stateVector).toEqual(before.stateVector);
    expect(hydrate(after.update).getMap('board').toJSON()).toEqual({
      existing: 'yes',
    });
    expect(service.mark(boardId)).toBe(1);
  });

  it('битый state vector не читается Yjs', () => {
    const service = new BoardDocumentsService();

    expect(() => service.syncStep1('board', new Uint8Array([128]))).toThrow();
  });
});
