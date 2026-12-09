import type { ThrottlerStorage } from '@nestjs/throttler';
import { RedisService } from './redis.service.js';

/** Сохраняет существующее фиксированное окно и общий счётчик между API-инстансами. */
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: Pick<RedisService, 'incrementWindow'>) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
  ): ReturnType<ThrottlerStorage['increment']> {
    try {
      const { count, retryAfterSeconds } = await this.redis.incrementWindow(
        key,
        Math.ceil(ttl / 1000),
      );
      const isBlocked = count > limit;
      return {
        totalHits: count,
        timeToExpire: retryAfterSeconds,
        isBlocked,
        timeToBlockExpire: isBlocked ? retryAfterSeconds : 0,
      };
    } catch {
      // Как и раньше, недоступность Redis не блокирует вход.
      return {
        totalHits: 0,
        timeToExpire: 0,
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }
  }
}
