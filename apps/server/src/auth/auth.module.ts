import { Module } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './http/auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccessTokenGuard } from './tokens/access-token.guard.js';
import { TokensModule } from './tokens/tokens.module.js';
import { PasswordService } from './password/password.service.js';
import { OriginGuard } from './http/origin.guard.js';
import { RefreshSessionRepository } from './sessions/refresh-session.repository.js';
import { RefreshSessionService } from './sessions/refresh-session.service.js';

@Module({
  imports: [UsersModule, PrismaModule, TokensModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    RefreshSessionService,
    RefreshSessionRepository,
    ThrottlerGuard,
    OriginGuard,
    AccessTokenGuard,
  ],
  exports: [AuthService, TokensModule, AccessTokenGuard, RefreshSessionService],
})
export class AuthModule {}
