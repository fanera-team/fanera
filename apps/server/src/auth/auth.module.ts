import { Module } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { RedisModule } from '../infra/redis/redis.module.js';
import { RedisService } from '../infra/redis/redis.service.js';
import { RedisThrottlerStorage } from '../infra/redis/throttler-storage.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './http/auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccessTokenService } from './tokens/access-token.service.js';
import { AccessTokenGuard } from './tokens/access-token.guard.js';
import { PasswordService } from './password/password.service.js';
import { OriginGuard } from './http/origin.guard.js';
import { RefreshSessionRepository } from './sessions/refresh-session.repository.js';
import { RefreshSessionService } from './sessions/refresh-session.service.js';

@Module({
  imports: [
    UsersModule,
    PrismaModule,
    RedisModule,
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({
        throttlers: [{ limit: 5, ttl: 60_000 }],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    AccessTokenService,
    RefreshSessionService,
    RefreshSessionRepository,
    ThrottlerGuard,
    OriginGuard,
    AccessTokenGuard,
  ],
  exports: [
    AuthService,
    AccessTokenService,
    AccessTokenGuard,
    RefreshSessionService,
  ],
})
export class AuthModule {}
