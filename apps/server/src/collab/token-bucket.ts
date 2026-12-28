/**
 * Token bucket для ограничения частоты WS-событий в памяти процесса:
 * сокет живёт на одном инстансе (websocket.md §5).
 */
export class TokenBucket {
  private tokens: number;
  private lastRefillAt: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
  ) {
    this.tokens = capacity;
    this.lastRefillAt = performance.now();
  }

  /** Списывает токен, если он есть. Время двигается только вперёд. */
  tryTake(): boolean {
    this.refill();

    if (this.tokens < 1) return false;

    this.tokens -= 1;
    return true;
  }

  private refill(): void {
    const current = performance.now();
    const elapsedMs = current - this.lastRefillAt;
    if (elapsedMs === 0) return;

    this.tokens = Math.min(
      this.capacity,
      this.tokens + (elapsedMs / 1000) * this.refillPerSecond,
    );
    this.lastRefillAt = current;
  }
}
