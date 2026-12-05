import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { RedisModule } from '../infra/redis/redis.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccessTokenService } from './access-token.service.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { PasswordService } from './password.service.js';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';
import { RefreshSessionRepository } from './refresh-session.repository.js';
import { RefreshSessionService } from './refresh-session.service.js';

@Module({
  imports: [UsersModule, PrismaModule, RedisModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    AccessTokenService,
    RefreshSessionService,
    RefreshSessionRepository,
    LoginRateLimitGuard,
    { provide: APP_GUARD, useClass: AccessTokenGuard },
  ],
  exports: [AuthService, AccessTokenService, RefreshSessionService],
})
export class AuthModule {}
