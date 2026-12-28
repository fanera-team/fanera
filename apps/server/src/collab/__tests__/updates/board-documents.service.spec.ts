import * as Y from 'yjs';
import { hydrate } from '../../../../test/fixtures/yjs.fixture.js';
import { BoardDocumentsService } from '../../updates/board-documents.service.js';
import { COLLAB_LIMITS } from '../../collab-limits.js';

function boardUpdate(entries: Record<string, string>): Uint8Array {
  const doc = new Y.Doc();
  for (const [key, value] of Object.entries(entries)) {
    doc.getMap('board').set(key, value);
  }
  return Y.encodeStateAsUpdate(doc);
}

function elementsOf(
  service: BoardDocumentsService,
  boardId: string,
): Y.Map<unknown> {
  const sync = service.syncStep1(boardId, Y.encodeStateVector(new Y.Doc()));
  return hydrate(sync.update).getMap('elements');
}

describe('BoardDocumentsService', () => {
  it('битый update не меняет документ и номер', () => {
    const service = new BoardDocumentsService();
    const boardId = 'board';
    const valid = boardUpdate({ existing: 'yes' });
    service.applyClientUpdate(boardId, valid);

    const before = service.syncStep1(boardId, Y.encodeStateVector(new Y.Doc()));

    // Валидные структуры и обрезанный delete set в хвосте.
    const broken = boardUpdate({ k: 'v', k2: '42' }).slice(0, -1);
    expect(() => service.applyClientUpdate(boardId, broken)).toThrow();

    const after = service.syncStep1(boardId, Y.encodeStateVector(new Y.Doc()));
    expect(after.stateVector).toEqual(before.stateVector);
    expect(hydrate(after.update).getMap('board').toJSON()).toEqual({
      existing: 'yes',
    });
    expect(service.mark(boardId)).toBe(1);
  });
});

describe('BoardDocumentsService: лимит элементов', () => {
  it('запоминает только добавленные элементы, а не изменённые', () => {
    const service = new BoardDocumentsService();
    const boardId = 'board';
    const doc = new Y.Doc();
    const elements = doc.getMap<Y.Map<unknown>>('elements');
    const element = new Y.Map<unknown>();
    elements.set('a', element);

    const first = Y.encodeStateAsUpdate(doc);
    expect(service.applyClientUpdate(boardId, first)).toEqual({
      kind: 'applied',
      n: 1,
    });
    expect(elementsOf(service, boardId).size).toBe(1);

    const stateVector = Y.encodeStateVector(doc);
    element.set('x', 1);
    const modification = Y.encodeStateAsUpdate(doc, stateVector);
    expect(service.applyClientUpdate(boardId, modification)).toEqual({
      kind: 'applied',
      n: 2,
    });
    expect(elementsOf(service, boardId).size).toBe(1);
  });

  it('при жёстком лимите отдаёт одну правку без запрещённого элемента', () => {
    const service = new BoardDocumentsService();
    const boardId = 'board';
    const seedDoc = new Y.Doc();
    const seedElements = seedDoc.getMap<Y.Map<unknown>>('elements');
    for (let index = 0; index < COLLAB_LIMITS.elements.hardLimit; index += 1) {
      seedElements.set(`e${index}`, new Y.Map<unknown>());
    }
    const seed = Y.encodeStateAsUpdate(seedDoc);
    expect(service.applyClientUpdate(boardId, seed)).toEqual({
      kind: 'applied',
      n: 1,
      warning: 'ELEMENT_LIMIT',
    });

    // Изменение существующего элемента на пределе не считается новым.
    const existingElement = seedElements.get('e0');
    expect(existingElement).toBeDefined();
    if (!existingElement) return;
    const stateVector = Y.encodeStateVector(seedDoc);
    existingElement.set('x', 1);
    const modification = Y.encodeStateAsUpdate(seedDoc, stateVector);
    expect(service.applyClientUpdate(boardId, modification)).toEqual({
      kind: 'applied',
      n: 2,
      warning: 'ELEMENT_LIMIT',
    });

    const extraDoc = new Y.Doc();
    extraDoc.getMap('elements').set('extra', new Y.Map<unknown>());
    const result = service.applyClientUpdate(
      boardId,
      Y.encodeStateAsUpdate(extraDoc),
    );
    expect(result.kind).toBe('element_limit');
    if (result.kind !== 'element_limit') return;
    expect(service.mark(boardId)).toBe(4);

    const clientDoc = new Y.Doc();
    Y.applyUpdate(clientDoc, seed);
    const events: string[][] = [];
    const clientElements = clientDoc.getMap('elements');
    clientElements.observe((event) => {
      events.push([...event.changes.keys.keys()]);
    });

    Y.applyUpdate(clientDoc, result.broadcastUpdate);

    expect(clientElements.size).toBe(COLLAB_LIMITS.elements.hardLimit);
    expect(clientElements.has('extra')).toBe(false);
    expect(events.flat()).not.toContain('extra');
  });

  it('смешанная правка на жёстком лимите: изменённый элемент остаётся, новый удаляется', () => {
    const service = new BoardDocumentsService();
    const boardId = 'board';
    const seedDoc = new Y.Doc();
    const seedElements = seedDoc.getMap<Y.Map<unknown>>('elements');
    for (let index = 0; index < COLLAB_LIMITS.elements.hardLimit; index += 1) {
      seedElements.set(`e${index}`, new Y.Map<unknown>());
    }
    const seed = Y.encodeStateAsUpdate(seedDoc);
    service.applyClientUpdate(boardId, seed);

    // Одна правка: замена значения существующего ключа и новый ключ сверх лимита.
    const stateVector = Y.encodeStateVector(seedDoc);
    const replacement = new Y.Map<unknown>();
    replacement.set('x', 1);
    seedElements.set('e0', replacement);
    seedElements.set('extra', new Y.Map<unknown>());
    const mixed = Y.encodeStateAsUpdate(seedDoc, stateVector);

    const result = service.applyClientUpdate(boardId, mixed);
    expect(result.kind).toBe('element_limit');
    if (result.kind !== 'element_limit') return;

    const serverElements = elementsOf(service, boardId);
    expect(serverElements.size).toBe(COLLAB_LIMITS.elements.hardLimit);
    expect(serverElements.has('extra')).toBe(false);
    const serverElement = serverElements.get('e0') as
      Y.Map<unknown> | undefined;
    expect(serverElement?.get('x')).toBe(1);

    const clientDoc = new Y.Doc();
    Y.applyUpdate(clientDoc, seed);
    Y.applyUpdate(clientDoc, result.broadcastUpdate);
    const clientElements = clientDoc.getMap('elements');
    expect(clientElements.size).toBe(COLLAB_LIMITS.elements.hardLimit);
    expect(clientElements.has('extra')).toBe(false);
    const clientElement = clientElements.get('e0') as
      Y.Map<unknown> | undefined;
    expect(clientElement?.get('x')).toBe(1);
  });
});
