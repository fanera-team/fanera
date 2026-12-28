import { AwarenessBatchService } from '../../awareness/awareness-batch.service.js';
import { COLLAB_LIMITS } from '../../collab-limits.js';

function item(userId: string) {
  return { update: new Uint8Array([1]), userId };
}

describe('AwarenessBatchService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('склеивает обновления разных авторов по доске в пачку раз в 50 мс', () => {
    const service = new AwarenessBatchService();
    const item1 = item('user-1');
    const item2 = item('user-2');
    const flush = vi.fn();

    expect(service.enqueue('board-1', 11, item1, flush)).toBe(true);
    expect(service.enqueue('board-1', 11, item2, flush)).toBe(true);

    vi.advanceTimersByTime(COLLAB_LIMITS.awareness.batchIntervalMs - 1);
    expect(flush).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(flush).toHaveBeenCalledOnce();
    expect(flush).toHaveBeenCalledWith([item1, item2]);
  });

  it('не буферизует небольшую комнату', () => {
    const service = new AwarenessBatchService();
    const flush = vi.fn();

    expect(
      service.enqueue(
        'board-1',
        COLLAB_LIMITS.awareness.batchThreshold,
        item('user-1'),
        flush,
      ),
    ).toBe(false);

    vi.advanceTimersByTime(COLLAB_LIMITS.awareness.batchIntervalMs);
    expect(flush).not.toHaveBeenCalled();
  });

  it('дописывает событие в открытую пачку, даже если комната уменьшилась', () => {
    const service = new AwarenessBatchService();
    const update = item('user-1');
    const removal = item('user-1');
    const flush = vi.fn();

    expect(service.enqueue('board-1', 11, update, flush)).toBe(true);
    expect(
      service.enqueue(
        'board-1',
        COLLAB_LIMITS.awareness.batchThreshold,
        removal,
        flush,
      ),
    ).toBe(true);

    vi.advanceTimersByTime(COLLAB_LIMITS.awareness.batchIntervalMs);
    expect(flush).toHaveBeenCalledOnce();
    expect(flush).toHaveBeenCalledWith([update, removal]);
  });

  it('держит отдельные пачки по доскам', () => {
    const service = new AwarenessBatchService();
    const item1 = item('user-1');
    const item2 = item('user-2');
    const first = vi.fn();
    const second = vi.fn();

    service.enqueue('board-1', 11, item1, first);
    service.enqueue('board-2', 11, item2, second);

    vi.advanceTimersByTime(COLLAB_LIMITS.awareness.batchIntervalMs);
    expect(first).toHaveBeenCalledWith([item1]);
    expect(second).toHaveBeenCalledWith([item2]);
  });

  it('очищает таймеры при остановке', () => {
    const service = new AwarenessBatchService();
    const flush = vi.fn();

    service.enqueue('board-1', 11, item('user-1'), flush);
    service.enqueue('board-2', 11, item('user-2'), flush);

    service.onModuleDestroy();
    vi.advanceTimersByTime(COLLAB_LIMITS.awareness.batchIntervalMs * 2);

    expect(flush).not.toHaveBeenCalled();
  });
});
