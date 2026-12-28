import { Module } from '@nestjs/common';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { AccessRepository } from './access.repository.js';
import { PermissionGuard } from './http/permission.guard.js';
import { PermissionService } from './permission.service.js';
import { WsBoardRoleInterceptor } from './ws/ws-board-role.interceptor.js';

/**
 * Права на ресурсы: один сервис для HTTP и WebSocket (Р-16).
 */
@Module({
  imports: [PrismaModule],
  providers: [
    AccessRepository,
    PermissionService,
    PermissionGuard,
    WsBoardRoleInterceptor,
  ],
  exports: [PermissionService, PermissionGuard, WsBoardRoleInterceptor],
})
export class AccessModule {}
