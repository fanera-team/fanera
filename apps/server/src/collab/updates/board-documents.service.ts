import type { DocUpdateSuccess, SyncStep1Success } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import * as Y from 'yjs';
import { COLLAB_LIMITS } from '../collab-limits.js';

const ELEMENTS_MAP = 'elements';
const SERVER_REPAIR_ORIGIN = 'server-repair';

type BoardDocument = {
  doc: Y.Doc;
  /** Корневая map `elements` внутри `doc`. */
  elements: Y.Map<unknown>;
  /** Номер «всё, что в памяти»: сколько обновлений процесс применил. */
  n: number;
};

/** Итог правки клиента с учётом лимита элементов (deep-dive §10). */
export type ClientUpdateResult =
  | {
      kind: 'applied';
      n: number;
      warning?: NonNullable<DocUpdateSuccess['warning']>;
    }
  | {
      kind: 'element_limit';
      /** Исходная правка и починка одной правкой: элемент не мелькает у других. */
      broadcastUpdate: Uint8Array;
    };

/** Выполняет `change` и возвращает ключи, которые он добавил в `map`. */
function collectAddedKeys(map: Y.Map<unknown>, change: () => void): string[] {
  const addedKeys: string[] = [];
  const observer = (event: Y.YMapEvent<unknown>) => {
    for (const [key, { action }] of event.changes.keys) {
      if (action === 'add') addedKeys.push(key);
    }
  };

  map.observe(observer);
  try {
    change();
  } finally {
    map.unobserve(observer);
  }

  return addedKeys;
}

/**
 * Y.Doc открытых досок в памяти процесса. Загрузку снимка и лога,
 * выгрузку пустых досок и запись добавят #70/#71.
 *
 * `n` — номер «всё, что сейчас в памяти» (Р-32, deep-dive §7): без буфера
 * записи это счётчик применённых обновлений. В #70/#71 его заменит `buffer.mark()`,
 * а смысл для клиента не изменится.
 */
@Injectable()
export class BoardDocumentsService {
  private readonly documents = new Map<string, BoardDocument>();

  applyClientUpdate(boardId: string, update: Uint8Array): ClientUpdateResult {
    const document = this.getOrCreate(boardId);

    return this.applyWithElementLimit(document, update);
  }

  /** Текущий номер: всё, что к этому моменту лежит в памяти. */
  mark(boardId: string): number {
    return this.documents.get(boardId)?.n ?? 0;
  }

  /**
   * Ответ на `sync:step1`: diff с тем, что есть у сервера, но отсутствует
   * у клиента, и state vector сервера.
   */
  syncStep1(boardId: string, stateVector: Uint8Array): SyncStep1Success {
    const { doc, n } = this.getOrCreate(boardId);

    return {
      update: Y.encodeStateAsUpdate(doc, stateVector),
      stateVector: Y.encodeStateVector(doc),
      n,
    };
  }

  /**
   * Применяет update и сдвигает `n`. Без политик: используется для правок
   * клиента, а в #70/#71 — и для серверных (загрузка снимка, починки).
   *
   * `decodeUpdate` отсекает синтаксически битый update, но не гарантирует
   * интегрируемость: часть структур может примениться до падения Yjs.
   * Известное ограничение #69 (только подменённый editor+); атомарного
   * отката до персистентности #70/#71 нет.
   */
  private applyUpdate(document: BoardDocument, update: Uint8Array): void {
    Y.decodeUpdate(update);
    Y.applyUpdate(document.doc, update);
    document.n += 1;
  }

  /**
   * Применяет правку клиента и урегулирует лимит элементов: мягкий —
   * предупреждение, жёсткий — починка удаляет только добавленное этой правкой.
   */
  private applyWithElementLimit(
    document: BoardDocument,
    clientUpdate: Uint8Array,
  ): ClientUpdateResult {
    const countBefore = document.elements.size;
    const addedElementIds = collectAddedKeys(document.elements, () =>
      this.applyUpdate(document, clientUpdate),
    );
    const countAfter = document.elements.size;

    const { softLimit, hardLimit } = COLLAB_LIMITS.elements;

    // Доску, уже превысившую лимит, всё ещё можно редактировать и чистить.
    if (countAfter > hardLimit && countAfter > countBefore) {
      const repairUpdate = this.removeElements(document, addedElementIds);

      return {
        kind: 'element_limit',
        // Рассылаем clientUpdate и repairUpdate вместе, одним пакетом.
        // У автора clientUpdate уже применён, а repairUpdate уберёт элемент
        // и из его документа. Остальные получат добавление и удаление
        // новых элементов одним шагом — без мигания на экране.
        broadcastUpdate: Y.mergeUpdates([clientUpdate, repairUpdate]),
      };
    }

    if (countAfter > softLimit) {
      return { kind: 'applied', n: document.n, warning: 'ELEMENT_LIMIT' };
    }

    return { kind: 'applied', n: document.n };
  }

  /** Серверная починка: удаляет элементы и возвращает правку с удалением. */
  private removeElements(
    document: BoardDocument,
    elementIds: string[],
  ): Uint8Array {
    const stateVectorBefore = Y.encodeStateVector(document.doc);

    document.doc.transact(() => {
      for (const id of elementIds) document.elements.delete(id);
    }, SERVER_REPAIR_ORIGIN);

    document.n += 1;
    return Y.encodeStateAsUpdate(document.doc, stateVectorBefore);
  }

  private getOrCreate(boardId: string): BoardDocument {
    let document = this.documents.get(boardId);

    if (!document) {
      const doc = new Y.Doc();
      document = { doc, elements: doc.getMap(ELEMENTS_MAP), n: 0 };
      this.documents.set(boardId, document);
    }

    return document;
  }
}
