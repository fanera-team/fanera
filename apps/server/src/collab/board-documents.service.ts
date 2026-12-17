import { Injectable } from '@nestjs/common';
import * as Y from 'yjs';

type BoardDocument = {
  doc: Y.Doc;
  /** Сколько правок этот процесс принял в память: номер «всё, что в памяти». */
  n: number;
};

/**
 * Y.Doc открытых досок в памяти процесса. Загрузку снимка и лога,
 * выгрузку пустых досок и запись добавят #70/#71.
 *
 * `n` — номер «всё, что сейчас в памяти» (Р-32, deep-dive §7): без буфера
 * записи это счётчик принятых правок. В #70/#71 его заменит `buffer.mark()`,
 * а смысл для клиента не изменится.
 */
@Injectable()
export class BoardDocumentsService {
  private readonly documents = new Map<string, BoardDocument>();

  /**
   * Применяет правку и возвращает её номер. `decodeUpdate` разбирает структуры
   * и delete set и отсекает синтаксически битый update до применения, но не
   * проверяет интегрируемость: на структурно битом update Yjs может изменить
   * документ и упасть уже после применения части структур. Исключение уходит
   * вызывающему, `n` при этом не увеличивается.
   *
   * Известное ограничение #69 (принято сознательно): такой update приходит
   * только от намеренно подменённого клиента с ролью editor+ — обычный
   * Yjs-клиент таких байтов не выдаёт. Атомарного отката у Yjs нет, а
   * восстановление документа из снапшота и лога появится вместе с
   * персистентностью (#70/#71); до тех пор частично применённая правка
   * остаётся в памяти до перезапуска процесса.
   */
  applyUpdate(boardId: string, update: Uint8Array): number {
    const document = this.get(boardId);

    Y.decodeUpdate(update);
    Y.applyUpdate(document.doc, update);
    document.n += 1;

    return document.n;
  }

  /** Текущий номер: всё, что к этому моменту лежит в памяти. */
  mark(boardId: string): number {
    return this.get(boardId).n;
  }

  /** Diff для клиента, который есть у сервера, но отсутствует у клиента
   * и state vector сервера — ответ на `sync:step1`. */
  syncStep1(
    boardId: string,
    stateVector: Uint8Array,
  ): { update: Uint8Array; stateVector: Uint8Array; n: number } {
    const document = this.get(boardId);

    return {
      update: Y.encodeStateAsUpdate(document.doc, stateVector),
      stateVector: Y.encodeStateVector(document.doc),
      n: document.n,
    };
  }

  private get(boardId: string): BoardDocument {
    let document = this.documents.get(boardId);

    if (!document) {
      document = { doc: new Y.Doc(), n: 0 };
      this.documents.set(boardId, document);
    }

    return document;
  }
}
