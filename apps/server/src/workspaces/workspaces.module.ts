import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../common/idempotency/idempotency.module.js';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { WorkspacesController } from './workspaces.controller.js';
import { WorkspacesRepository } from './workspaces.repository.js';
import { WorkspacesService } from './workspaces.service.js';
import { AccessModule } from '../access/access.module.js';
import { UsersModule } from '../users/users.module.js';

@Module({
  imports: [PrismaModule, IdempotencyModule, AccessModule, UsersModule],
  controllers: [WorkspacesController],
  providers: [WorkspacesService, WorkspacesRepository],
})
export class WorkspacesModule {}
