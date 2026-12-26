import type { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import type { Env } from '../src/config/env.schema.js';
import { RedisSubscriberService } from '../src/infra/redis/redis-subscriber.service.js';

const REDIS_URL = 'redis://localhost:6379';

describe('RedisSubscriberService (e2e)', () => {
  const config = { get: () => REDIS_URL } as unknown as ConfigService<
    Env,
    true
  >;
  const publisher = new Redis(REDIS_URL);
  let subscriber: RedisSubscriberService;
  let channel: string;

  beforeEach(() => {
    subscriber = new RedisSubscriberService(config);
    channel = `test:pubsub:${randomUUID()}`;
  });

  afterEach(() => subscriber.onApplicationShutdown());
  afterAll(async () => publisher.quit());

  it('доставляет сообщения, пока жив хотя бы один слушатель', async () => {
    const first = vi.fn();
    const second = vi.fn();
    await subscriber.onModuleInit();
    await subscriber.subscribe(channel, first);
    await subscriber.subscribe(channel, second);

    await publisher.publish(channel, 'both');
    await vi.waitFor(() => {
      expect(first).toHaveBeenCalledWith('both');
      expect(second).toHaveBeenCalledWith('both');
    });

    await subscriber.unsubscribe(channel, first);
    await publisher.publish(channel, 'only second');
    await vi.waitFor(() => expect(second).toHaveBeenCalledWith('only second'));
    expect(first).not.toHaveBeenCalledWith('only second');

    await subscriber.unsubscribe(channel, second);
    // PUBLISH возвращает число подписчиков канала.
    expect(await publisher.publish(channel, 'nobody')).toBe(0);
  });

  it('подписка без соединения не падает и оформляется после подключения', async () => {
    const listener = vi.fn();
    await subscriber.subscribe(channel, listener);

    await subscriber.onModuleInit();
    await vi.waitFor(async () =>
      expect(await publisher.publish(channel, 'hello')).toBe(1),
    );
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith('hello'));
  });
});
