import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Env } from '../src/config/env.schema.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { RedisThrottlerStorage } from '../src/infra/redis/throttler-storage.js';

describe('RedisService.incrementWindow (e2e)', () => {
  const config = {
    get: () => 'redis://localhost:6379',
  } as unknown as ConfigService<Env, true>;
  const redis = new RedisService(config);

  beforeAll(async () => redis.onModuleInit());
  afterAll(async () => redis.onApplicationShutdown());

  it('считает независимо по ключам и не продлевает окно', async () => {
    const firstKey = `test:counter:${randomUUID()}`;
    const secondKey = `test:counter:${randomUUID()}`;

    expect(await redis.incrementWindow(firstKey, 2)).toEqual({
      count: 1,
      retryAfterSeconds: 2,
    });
    expect((await redis.incrementWindow(firstKey, 2)).count).toBe(2);
    expect((await redis.incrementWindow(secondKey, 2)).count).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 1100));
    const later = await redis.incrementWindow(firstKey, 2);
    expect(later.count).toBe(3);
    expect(later.retryAfterSeconds).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect((await redis.incrementWindow(firstKey, 2)).count).toBe(1);
  });

  it('делит лимит входа между двумя соединениями и освобождает его после окна', async () => {
    const anotherRedis = new RedisService(config);
    await anotherRedis.onModuleInit();
    try {
      const first = new RedisThrottlerStorage(redis);
      const second = new RedisThrottlerStorage(anotherRedis);
      const key = `test:throttler:${randomUUID()}`;

      for (let attempt = 1; attempt <= 5; attempt++) {
        const storage = attempt % 2 === 0 ? second : first;
        const result = await storage.increment(key, 2_000, 5);
        expect(result.totalHits).toBe(attempt);
        expect(result.isBlocked).toBe(false);
      }

      const blocked = await second.increment(key, 2_000, 5);
      expect(blocked).toMatchObject({ totalHits: 6, isBlocked: true });
      expect(blocked.timeToBlockExpire).toBeGreaterThan(0);

      await new Promise((resolve) => setTimeout(resolve, 2100));
      const afterWindow = await first.increment(key, 2_000, 5);
      expect(afterWindow).toMatchObject({ totalHits: 1, isBlocked: false });
    } finally {
      await anotherRedis.onApplicationShutdown();
    }
  });
});
