import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Env } from '../src/config/env.schema.js';
import { RedisService } from '../src/infra/redis/redis.service.js';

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
});
