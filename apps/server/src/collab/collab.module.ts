import { Module } from '@nestjs/common';
import { CollabRepository } from './collab.repository.js';
import { PrismaModule } from '../infra/prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [CollabRepository],
  exports: [CollabRepository],
})
export class CollabModule {}
