import { Module } from '@nestjs/common';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { CollabRepository } from './collab.repository.js';
import { DocumentLoader } from './document-loader.service.js';

/** Документ доски в БД, без шлюза: понадобится и worker'у. */
@Module({
  imports: [PrismaModule],
  providers: [CollabRepository, DocumentLoader],
  exports: [CollabRepository, DocumentLoader],
})
export class CollabStorageModule {}
