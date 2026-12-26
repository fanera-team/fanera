import { Module } from '@nestjs/common';
import { RedisSubscriberService } from './redis-subscriber.service.js';

/** Отдельно от RedisModule: второе соединение нужно только роли collab. */
@Module({
  providers: [RedisSubscriberService],
  exports: [RedisSubscriberService],
})
export class RedisSubscriberModule {}
