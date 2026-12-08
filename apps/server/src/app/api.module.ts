import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module.js';
import { AccessTokenGuard } from '../auth/tokens/access-token.guard.js';
import { BoardsModule } from '../boards/boards.module.js';
import { CoreModule } from '../core/core.module.js';
import { RedisModule } from '../infra/redis/redis.module.js';
import { RedisService } from '../infra/redis/redis.service.js';
import { RedisThrottlerStorage } from '../infra/redis/throttler-storage.js';
import { UsersModule } from '../users/users.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';

/**
 * Роль api: ядро (конфиг, /health, /metrics) плюс HTTP-контроллеры фич.
 * Здесь и только здесь подключаются фичи, которым нужен REST.
 */
@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({
        throttlers: [{ limit: 5, ttl: 60_000 }],
        ipv6SubnetPrefix: 128,
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    AuthModule,
    UsersModule,
    WorkspacesModule,
    BoardsModule,
  ],
  providers: [{ provide: APP_GUARD, useExisting: AccessTokenGuard }],
})
export class ApiModule {}
