import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { IdempotencyModule } from '../common/idempotency/idempotency.module.js';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { BoardsController } from './boards.controller.js';
import { BoardsRepository } from './boards.repository.js';
import { BoardsService } from './boards.service.js';

@Module({
  imports: [PrismaModule, IdempotencyModule, AccessModule],
  controllers: [BoardsController],
  providers: [BoardsService, BoardsRepository],
})
export class BoardsModule {}
