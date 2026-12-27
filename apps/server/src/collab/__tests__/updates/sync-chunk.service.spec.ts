import { randomUUID } from 'node:crypto';
import type { SyncChunkPayload } from '@fanera/contracts';
import { COLLAB_LIMITS } from '../../collab-limits.js';
import { SyncChunkService } from '../../updates/sync-chunk.service.js';

const SOCKET = 'socket-1';

function payload(
  bytes: Uint8Array,
  overrides: Partial<{
    transferId: string;
    index: number;
    total: number;
  }> = {},
): SyncChunkPayload {
  return {
    transferId: randomUUID(),
    index: 0,
    total: 1,
    bytes,
    ...overrides,
  };
}

function startTransfer(
  service: SyncChunkService,
  transferId: string,
  total: number,
) {
  return service.accept(
    SOCKET,
    payload(new Uint8Array([1]), { transferId, total }),
  );
}

/** Первый кусок принят, плохой кусок отклонён, старая передача сброшена. */
function expectRejectedAndReset(
  service: SyncChunkService,
  transferId: string,
  total: number,
  badChunk: SyncChunkPayload,
): void {
  expect(startTransfer(service, transferId, total)).toEqual({
    kind: 'chunk',
    next: 1,
  });
  expect(service.accept(SOCKET, badChunk)).toEqual({
    kind: 'error',
    code: 'INVALID_UPDATE',
  });

  expect(
    service.accept(
      SOCKET,
      payload(new Uint8Array([2]), { transferId, index: 1, total }),
    ),
  ).toEqual({ kind: 'error', code: 'INVALID_UPDATE' });
}

describe('SyncChunkService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('собирает куски строго по порядку и отдаёт целый update', () => {
    const service = new SyncChunkService();
    const transferId = randomUUID();
    const first = new Uint8Array([1, 2, 3]);
    const second = new Uint8Array([4, 5]);

    expect(
      service.accept(
        SOCKET,
        payload(first, { transferId, index: 0, total: 2 }),
      ),
    ).toEqual({ kind: 'chunk', next: 1 });

    const result = service.accept(
      SOCKET,
      payload(second, { transferId, index: 1, total: 2 }),
    );
    expect(result).toEqual({
      kind: 'complete',
      update: new Uint8Array([1, 2, 3, 4, 5]),
    });

    // После завершения сокет может начать новую передачу.
    expect(
      service.accept(SOCKET, payload(new Uint8Array([9]), { total: 1 })),
    ).toEqual({ kind: 'complete', update: new Uint8Array([9]) });
  });

  it('отклоняет нарушение порядка и сбрасывает передачу', () => {
    const service = new SyncChunkService();
    const transferId = randomUUID();

    expectRejectedAndReset(
      service,
      transferId,
      3,
      payload(new Uint8Array([2]), { transferId, index: 2, total: 3 }),
    );
  });

  it('отклоняет передачу с другим transferId или total', () => {
    const service = new SyncChunkService();
    const transferId = randomUUID();

    expect(startTransfer(service, transferId, 2)).toEqual({
      kind: 'chunk',
      next: 1,
    });
    expect(
      service.accept(
        SOCKET,
        payload(new Uint8Array([2]), {
          transferId: randomUUID(),
          index: 1,
          total: 2,
        }),
      ),
    ).toEqual({ kind: 'error', code: 'INVALID_UPDATE' });

    expect(startTransfer(service, transferId, 2)).toEqual({
      kind: 'chunk',
      next: 1,
    });
    expect(
      service.accept(
        SOCKET,
        payload(new Uint8Array([2]), { transferId, index: 1, total: 3 }),
      ),
    ).toEqual({ kind: 'error', code: 'INVALID_UPDATE' });
  });

  it('отклоняет пустой кусок и сбрасывает передачу', () => {
    const service = new SyncChunkService();
    const transferId = randomUUID();

    expectRejectedAndReset(
      service,
      transferId,
      2,
      payload(new Uint8Array(0), { transferId, index: 1, total: 2 }),
    );
  });

  it('отклоняет передачу с total больше предела кусков', () => {
    const service = new SyncChunkService();

    expect(
      service.accept(
        SOCKET,
        payload(new Uint8Array([1]), {
          total: COLLAB_LIMITS.transfer.maxChunks + 1,
        }),
      ),
    ).toEqual({ kind: 'error', code: 'TOO_LARGE' });
  });

  it('не принимает кусок больше 512 КБ и собранное больше 12 МБ', () => {
    const service = new SyncChunkService();

    expect(
      service.accept(
        SOCKET,
        payload(new Uint8Array(COLLAB_LIMITS.transfer.chunkMaxBytes + 1), {
          total: 1,
        }),
      ),
    ).toEqual({ kind: 'error', code: 'TOO_LARGE' });

    const chunk = new Uint8Array(COLLAB_LIMITS.transfer.chunkMaxBytes);
    const total =
      Math.floor(
        COLLAB_LIMITS.transfer.maxBytes / COLLAB_LIMITS.transfer.chunkMaxBytes,
      ) + 1;
    const transferId = randomUUID();

    for (let index = 0; index < total - 1; index += 1) {
      expect(
        service.accept(SOCKET, payload(chunk, { transferId, index, total })),
      ).toEqual({ kind: 'chunk', next: index + 1 });
    }

    expect(
      service.accept(
        SOCKET,
        payload(chunk, { transferId, index: total - 1, total }),
      ),
    ).toEqual({ kind: 'error', code: 'TOO_LARGE' });
  });

  it('возвращает TRANSFER_EXPIRED, если передача не уложилась в 60 секунд', () => {
    vi.useFakeTimers();

    const service = new SyncChunkService();
    const transferId = randomUUID();
    startTransfer(service, transferId, 2);

    vi.advanceTimersByTime(COLLAB_LIMITS.transfer.timeoutMs + 1);

    expect(
      service.accept(
        SOCKET,
        payload(new Uint8Array([2]), { transferId, index: 1, total: 2 }),
      ),
    ).toEqual({ kind: 'error', code: 'TRANSFER_EXPIRED' });

    // Новый transferId можно начинать сразу.
    expect(
      service.accept(SOCKET, payload(new Uint8Array([3]), { total: 1 })),
    ).toEqual({ kind: 'complete', update: new Uint8Array([3]) });
  });

  it('после drop старую передачу нельзя продолжить', () => {
    const service = new SyncChunkService();
    const transferId = randomUUID();

    startTransfer(service, transferId, 2);
    service.drop(SOCKET);

    expect(
      service.accept(
        SOCKET,
        payload(new Uint8Array([2]), { transferId, index: 1, total: 2 }),
      ),
    ).toEqual({ kind: 'error', code: 'INVALID_UPDATE' });
  });
});
