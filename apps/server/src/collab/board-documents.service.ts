import { Injectable, Logger } from '@nestjs/common';
import * as Y from 'yjs';
import { errorMessage } from '../infra/error-message.js';
import {
  type ChannelListener,
  RedisSubscriberService,
} from '../infra/redis/redis-subscriber.service.js';
import {
  collabDocChannel,
  parseCollabDocUpdate,
} from './collab-doc-channel.js';
import { DocumentLoader } from './document-loader.service.js';

type BoardDocument = {
  /** null, пока грузится */
  doc: Y.Doc | null;
  /** правки соседей, пришедшие во время загрузки */
  buffered: Uint8Array[];
  /** сколько правок приняли с момента загрузки */
  n: number;
  /** id сокетов, у которых открыта доска */
  holders: Set<string>;
  onMessage: ChannelListener;
  loaded: Promise<void>;
};

/**
 * Y.Doc открытых досок. Загружаем, когда пришёл первый сокет, выгружаем,
 * когда ушёл последний.
 *
 * `n` — номер «всё, что сейчас в памяти» (Р-32), в #71 его заменит
 * `buffer.mark()`.
 */
@Injectable()
export class BoardDocumentsService {
  private readonly logger = new Logger(BoardDocumentsService.name);
  private readonly documents = new Map<string, BoardDocument>();

  constructor(
    private readonly loader: DocumentLoader,
    private readonly subscriber: RedisSubscriberService,
  ) {}

  /** На каждый open нужен close с тем же holderId. */
  async open(boardId: string, holderId: string): Promise<void> {
    const document = this.documents.get(boardId) ?? this.startLoading(boardId);
    document.holders.add(holderId);

    await document.loaded;
  }

  close(boardId: string, holderId: string): void {
    const document = this.documents.get(boardId);
    if (!document?.holders.delete(holderId) || document.holders.size > 0) {
      return;
    }

    // TODO(#71): проверять, что буфер записи пуст. Пока в БД не пишем,
    // поэтому документ с правками выгружать нельзя — потеряем их.
    if (document.n > 0) return;

    this.unload(boardId, document);
  }

  /**
   * Применяет правку и возвращает её номер. `decodeUpdate` разбирает структуры
   * и delete set и отсекает синтаксически битый update до применения, но не
   * проверяет интегрируемость: на структурно битом update Yjs может изменить
   * документ и упасть уже после применения части структур. Исключение уходит
   * вызывающему, `n` при этом не увеличивается.
   *
   * Известное ограничение #69 (принято сознательно): такой update приходит
   * только от намеренно подменённого клиента с ролью editor+ — обычный
   * Yjs-клиент таких байтов не выдаёт. Атомарного отката у Yjs нет: частично
   * применённая правка остаётся в памяти, пока документ не выгрузят
   * и не прочитают из БД заново.
   */
  applyUpdate(boardId: string, update: Uint8Array): number {
    const document = this.getLoaded(boardId);

    Y.decodeUpdate(update);
    Y.applyUpdate(document.doc, update);
    document.n += 1;

    return document.n;
  }

  /** Текущий номер: всё, что к этому моменту лежит в памяти. */
  mark(boardId: string): number {
    return this.getLoaded(boardId).n;
  }

  /** Diff для клиента, который есть у сервера, но отсутствует у клиента
   * и state vector сервера — ответ на `sync:step1`. */
  syncStep1(
    boardId: string,
    stateVector: Uint8Array,
  ): { update: Uint8Array; stateVector: Uint8Array; n: number } {
    const document = this.getLoaded(boardId);

    return {
      update: Y.encodeStateAsUpdate(document.doc, stateVector),
      stateVector: Y.encodeStateVector(document.doc),
      n: document.n,
    };
  }

  private startLoading(boardId: string): BoardDocument {
    const document: BoardDocument = {
      doc: null,
      buffered: [],
      n: 0,
      holders: new Set(),
      onMessage: (message) => this.onMessage(boardId, message),
      loaded: Promise.resolve(),
    };
    this.documents.set(boardId, document);

    document.loaded = this.load(boardId, document).catch((error: unknown) => {
      this.unload(boardId, document);
      throw error;
    });

    return document;
  }

  private async load(boardId: string, document: BoardDocument): Promise<void> {
    // Подписка до чтения, иначе потеряем правку, пришедшую между ними
    await this.subscriber.subscribe(
      collabDocChannel(boardId),
      document.onMessage,
    );
    document.doc = await this.loader.load(boardId);

    // пока грузились, все ушли
    if (this.documents.get(boardId) !== document) return;
    for (const update of document.buffered.splice(0)) {
      this.applyFromNeighbour(boardId, update);
    }
  }

  private unload(boardId: string, document: BoardDocument): void {
    // доску могли уже открыть заново, новую запись не трогаем
    if (this.documents.get(boardId) === document) {
      this.documents.delete(boardId);
    }
    document.doc?.destroy();
    void this.subscriber.unsubscribe(
      collabDocChannel(boardId),
      document.onMessage,
    );
  }

  private onMessage(boardId: string, message: string): void {
    let update: Uint8Array;
    try {
      update = parseCollabDocUpdate(message);
    } catch (error) {
      this.logger.warn(
        `Invalid collab:doc message for board ${boardId}: ${errorMessage(error)}`,
      );
      return;
    }

    const document = this.documents.get(boardId);
    if (!document) return;
    if (document.doc) this.applyFromNeighbour(boardId, update);
    else document.buffered.push(update);
  }

  private applyFromNeighbour(boardId: string, update: Uint8Array): void {
    try {
      this.applyUpdate(boardId, update);
    } catch (error) {
      this.logger.warn(
        `Failed to apply collab:doc update for board ${boardId}: ${errorMessage(error)}`,
      );
    }
  }

  private getLoaded(boardId: string): BoardDocument & { doc: Y.Doc } {
    const document = this.documents.get(boardId);
    if (!isLoaded(document)) {
      throw new Error(`Document of board ${boardId} is not open`);
    }

    return document;
  }
}

function isLoaded(
  document: BoardDocument | undefined,
): document is BoardDocument & { doc: Y.Doc } {
  return document !== undefined && document.doc !== null;
}
