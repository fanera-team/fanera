import { Module } from '@nestjs/common';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { RedisModule } from '../infra/redis/redis.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './http/auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccessTokenService } from './tokens/access-token.service.js';
import { AccessTokenGuard } from './tokens/access-token.guard.js';
import { PasswordService } from './password/password.service.js';
import { LoginRateLimitGuard } from './http/login-rate-limit.guard.js';
import { OriginGuard } from './http/origin.guard.js';
import { RefreshSessionRepository } from './sessions/refresh-session.repository.js';
import { RefreshSessionService } from './sessions/refresh-session.service.js';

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
