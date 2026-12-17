import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { TokensModule } from '../auth/tokens/tokens.module.js';
import { BoardDocumentsService } from './board-documents.service.js';
import { CollabHandshakeService } from './collab-handshake.service.js';
import { CollabGateway } from './collab.gateway.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';
import { CollabRepository } from './collab.repository.js';

/**
 * Фича collab: WS-шлюз, проверка handshake и Y.Doc в памяти.
 * Права берём из AccessModule (один источник с HTTP),
 * access-токены — из TokensModule.
 */
@Module({
  imports: [AccessModule, TokensModule, PrismaService],
  providers: [
    CollabGateway,
    CollabRepository,
    CollabHandshakeService,
    BoardDocumentsService,
  ],
  exports: [CollabRepository],
})
export class CollabModule {}
