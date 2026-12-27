import { COLLAB_LIMITS } from '../collab-limits.js';
import { RateLimiterService } from '../rate-limiter.service.js';

describe('RateLimiterService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ограничивает частоту doc:update по сокету', () => {
    const limiter = new RateLimiterService();

    for (let i = 0; i < COLLAB_LIMITS.docUpdate.burst; i += 1) {
      expect(limiter.takeDocUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeDocUpdate('socket-a')).toBe(false);
    // Лимит другого сокета независим.
    expect(limiter.takeDocUpdate('socket-b')).toBe(true);
  });

  it('ограничивает частоту awareness:update по сокету', () => {
    const limiter = new RateLimiterService();

    for (let i = 0; i < COLLAB_LIMITS.awareness.burst; i += 1) {
      expect(limiter.takeAwarenessUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeAwarenessUpdate('socket-a')).toBe(false);
  });

  it('исчерпанный лимит doc:update не расходует awareness:update на том же сокете', () => {
    const limiter = new RateLimiterService();

    for (let i = 0; i < COLLAB_LIMITS.docUpdate.burst; i += 1) {
      expect(limiter.takeDocUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeDocUpdate('socket-a')).toBe(false);

    for (let i = 0; i < COLLAB_LIMITS.awareness.burst; i += 1) {
      expect(limiter.takeAwarenessUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeAwarenessUpdate('socket-a')).toBe(false);
  });

  it('исчерпанный лимит awareness:update не расходует doc:update на том же сокете', () => {
    const limiter = new RateLimiterService();

    for (let i = 0; i < COLLAB_LIMITS.awareness.burst; i += 1) {
      expect(limiter.takeAwarenessUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeAwarenessUpdate('socket-a')).toBe(false);

    for (let i = 0; i < COLLAB_LIMITS.docUpdate.burst; i += 1) {
      expect(limiter.takeDocUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeDocUpdate('socket-a')).toBe(false);
  });

  it('восстанавливает лимиты по времени после исчерпания', () => {
    const limiter = new RateLimiterService();

    for (let i = 0; i < COLLAB_LIMITS.docUpdate.burst; i += 1) {
      limiter.takeDocUpdate('socket-a');
    }
    for (let i = 0; i < COLLAB_LIMITS.awareness.burst; i += 1) {
      limiter.takeAwarenessUpdate('socket-a');
    }
    expect(limiter.takeDocUpdate('socket-a')).toBe(false);
    expect(limiter.takeAwarenessUpdate('socket-a')).toBe(false);

    vi.advanceTimersByTime(1000);

    for (let i = 0; i < COLLAB_LIMITS.docUpdate.ratePerSecond; i += 1) {
      expect(limiter.takeDocUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeDocUpdate('socket-a')).toBe(false);

    for (let i = 0; i < COLLAB_LIMITS.awareness.ratePerSecond; i += 1) {
      expect(limiter.takeAwarenessUpdate('socket-a')).toBe(true);
    }
    expect(limiter.takeAwarenessUpdate('socket-a')).toBe(false);
  });

  it('remove сбрасывает лимиты сокета', () => {
    const limiter = new RateLimiterService();

    for (let i = 0; i < COLLAB_LIMITS.awareness.burst; i += 1) {
      limiter.takeAwarenessUpdate('socket-a');
    }
    expect(limiter.takeAwarenessUpdate('socket-a')).toBe(false);

    limiter.remove('socket-a');
    expect(limiter.takeAwarenessUpdate('socket-a')).toBe(true);
  });
});
