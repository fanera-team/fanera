import { Injectable } from '@nestjs/common';
import { COLLAB_LIMITS } from './collab-limits.js';
import { TokenBucket } from './token-bucket.js';

type SocketBuckets = {
  docUpdate: TokenBucket;
  awarenessUpdate: TokenBucket;
};

/**
 * Частоты событий по сокету (websocket.md §5): `doc:update` — 30/с, burst 60;
 * `awareness:update` — 20/с. Лишние awareness-обновления молча отбрасываются.
 */
@Injectable()
export class RateLimiterService {
  private readonly buckets = new Map<string, SocketBuckets>();

  takeDocUpdate(socketId: string): boolean {
    return this.forSocket(socketId).docUpdate.tryTake();
  }

  takeAwarenessUpdate(socketId: string): boolean {
    return this.forSocket(socketId).awarenessUpdate.tryTake();
  }

  remove(socketId: string): void {
    this.buckets.delete(socketId);
  }

  private forSocket(socketId: string): SocketBuckets {
    let buckets = this.buckets.get(socketId);
    if (!buckets) {
      buckets = {
        docUpdate: new TokenBucket(
          COLLAB_LIMITS.docUpdate.burst,
          COLLAB_LIMITS.docUpdate.ratePerSecond,
        ),
        awarenessUpdate: new TokenBucket(
          COLLAB_LIMITS.awareness.burst,
          COLLAB_LIMITS.awareness.ratePerSecond,
        ),
      };
      this.buckets.set(socketId, buckets);
    }

    return buckets;
  }
}
