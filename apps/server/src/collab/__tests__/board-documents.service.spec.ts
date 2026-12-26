import * as Y from 'yjs';
import type {
  ChannelListener,
  RedisSubscriberService,
} from '../../infra/redis/redis-subscriber.service.js';
import { BoardDocumentsService } from '../board-documents.service.js';
import type { CollabDocMessage } from '../collab-doc-channel.js';
import type { DocumentLoader } from '../document-loader.service.js';

const BOARD = 'board';
const CHANNEL = 'collab:doc:board';

function boardUpdate(entries: Record<string, string>): Uint8Array {
  const doc = new Y.Doc();
  for (const [key, value] of Object.entries(entries)) {
    doc.getMap('board').set(key, value);
  }
  return Y.encodeStateAsUpdate(doc);
}

function boardDoc(entries: Record<string, string>): Y.Doc {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, boardUpdate(entries));
  return doc;
}

function neighbourMessage(update: Uint8Array): string {
  return JSON.stringify({
    type: 'update',
    from: 'instance-2',
    update: Buffer.from(update).toString('base64'),
  } satisfies CollabDocMessage);
}

describe('BoardDocumentsService', () => {
  const load = vi.fn<(boardId: string) => Promise<Y.Doc>>();
  // Pub/Sub в памяти: публикация доходит только до подписанных сейчас.
  const channels = new Map<string, Set<ChannelListener>>();
  const subscriber = {
    subscribe: vi.fn<RedisSubscriberService['subscribe']>(),
    unsubscribe: vi.fn<RedisSubscriberService['unsubscribe']>(),
  };
  let service: BoardDocumentsService;

  beforeEach(() => {
    vi.resetAllMocks();
    channels.clear();
    subscriber.subscribe.mockImplementation(async (channel, listener) => {
      const listeners = channels.get(channel) ?? new Set();
      channels.set(channel, listeners.add(listener));
    });
    subscriber.unsubscribe.mockImplementation(async (channel, listener) => {
      channels.get(channel)?.delete(listener);
    });
    load.mockImplementation(async () => new Y.Doc());

    service = new BoardDocumentsService(
      { load } as unknown as DocumentLoader,
      subscriber as unknown as RedisSubscriberService,
    );
  });

  function publish(message: string): void {
    for (const listener of channels.get(CHANNEL) ?? []) listener(message);
  }

  function content(): Record<string, unknown> {
    const { update } = service.syncStep1(
      BOARD,
      Y.encodeStateVector(new Y.Doc()),
    );
    const doc = new Y.Doc();
    Y.applyUpdate(doc, update);
    return doc.getMap('board').toJSON();
  }

  /** Загрузка, которую тест завершает сам. */
  function deferLoad(): (doc: Y.Doc) => void {
    let finish: (doc: Y.Doc) => void = () => undefined;
    load.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    return finish;
  }

  it('отдаёт загруженное содержимое, номер начинается с нуля', async () => {
    load.mockResolvedValueOnce(boardDoc({ sticker: 'db' }));

    await service.open(BOARD, 'a');

    expect(content()).toEqual({ sticker: 'db' });
    expect(service.mark(BOARD)).toBe(0);
  });

  it('одновременные открытия делят одну загрузку и один документ', async () => {
    await Promise.all([service.open(BOARD, 'a'), service.open(BOARD, 'b')]);
    service.applyUpdate(BOARD, boardUpdate({ k: 'v' }));

    expect(load).toHaveBeenCalledTimes(1);
    expect(content()).toEqual({ k: 'v' });
  });

  it('не теряет правку соседа, пришедшую во время чтения из БД', async () => {
    const finish = deferLoad();
    const opened = service.open(BOARD, 'a');
    await vi.waitFor(() => expect(load).toHaveBeenCalled());

    publish(neighbourMessage(boardUpdate({ neighbour: 'yes' })));
    finish(boardDoc({ sticker: 'db' }));
    await opened;

    expect(content()).toEqual({ sticker: 'db', neighbour: 'yes' });
    expect(service.mark(BOARD)).toBe(1);
  });

  it('применяет правку соседа к открытому документу и переживает мусор в канале', async () => {
    await service.open(BOARD, 'a');

    publish('not json');
    publish(JSON.stringify({ type: 'unknown' }));
    publish(neighbourMessage(new Uint8Array([255])));
    publish(neighbourMessage(boardUpdate({ neighbour: 'yes' })));

    expect(content()).toEqual({ neighbour: 'yes' });
    expect(service.mark(BOARD)).toBe(1);
  });

  it('выгружает документ и отписывается после ухода последнего', async () => {
    await service.open(BOARD, 'a');
    await service.open(BOARD, 'b');

    service.close(BOARD, 'a');
    service.close(BOARD, 'a');
    expect(service.mark(BOARD)).toBe(0);

    service.close(BOARD, 'b');
    expect(() => service.mark(BOARD)).toThrow('is not open');
    expect(channels.get(CHANNEL)?.size).toBe(0);

    await service.open(BOARD, 'c');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('не выгружает документ с правками, которых нет в БД', async () => {
    await service.open(BOARD, 'a');
    service.applyUpdate(BOARD, boardUpdate({ k: 'unsaved' }));
    service.close(BOARD, 'a');

    await service.open(BOARD, 'b');

    expect(load).toHaveBeenCalledTimes(1);
    expect(content()).toEqual({ k: 'unsaved' });
  });

  it('закрыли и снова открыли во время загрузки: старая загрузка не мешает новой', async () => {
    const finishFirst = deferLoad();
    const first = service.open(BOARD, 'a');
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    service.close(BOARD, 'a');

    load.mockResolvedValueOnce(boardDoc({ load: 'second' }));
    await service.open(BOARD, 'b');
    finishFirst(boardDoc({ load: 'first' }));
    await first;

    expect(content()).toEqual({ load: 'second' });
    publish(neighbourMessage(boardUpdate({ neighbour: 'yes' })));
    expect(service.mark(BOARD)).toBe(1);
  });

  it('ошибка загрузки доходит до всех, а следующее открытие читает заново', async () => {
    load.mockRejectedValueOnce(new Error('db is down'));

    const results = await Promise.allSettled([
      service.open(BOARD, 'a'),
      service.open(BOARD, 'b'),
    ]);
    expect(results.map(({ status }) => status)).toEqual([
      'rejected',
      'rejected',
    ]);
    expect(channels.get(CHANNEL)?.size).toBe(0);

    await service.open(BOARD, 'c');
    expect(content()).toEqual({});
  });

  it('битый update не меняет документ и номер', async () => {
    await service.open(BOARD, 'a');
    service.applyUpdate(BOARD, boardUpdate({ existing: 'yes' }));

    // Валидные структуры и обрезанный delete set в хвосте.
    const broken = boardUpdate({ k: 'v', k2: '42' }).slice(0, -1);
    expect(() => service.applyUpdate(BOARD, broken)).toThrow();

    expect(content()).toEqual({ existing: 'yes' });
    expect(service.mark(BOARD)).toBe(1);
  });

  it('битый state vector не читается Yjs', async () => {
    await service.open(BOARD, 'a');

    expect(() => service.syncStep1(BOARD, new Uint8Array([128]))).toThrow();
  });
});
