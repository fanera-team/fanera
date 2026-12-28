import { TokenBucket } from '../token-bucket.js';

describe('TokenBucket', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('даёт burst, затем восстанавливает токены по времени', () => {
    const bucket = new TokenBucket(2, 1);

    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(false);

    vi.advanceTimersByTime(500);
    expect(bucket.tryTake()).toBe(false);

    vi.advanceTimersByTime(500);
    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(false);

    // Восстановление не превышает ёмкость, даже если времени прошло много.
    vi.advanceTimersByTime(99_000);
    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(true);
    expect(bucket.tryTake()).toBe(false);
  });
});
