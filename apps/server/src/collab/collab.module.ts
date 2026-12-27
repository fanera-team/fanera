import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { TokensModule } from '../auth/tokens/tokens.module.js';
import { UsersModule } from '../users/users.module.js';
import { BoardDocumentsService } from './board-documents.service.js';
import { HandshakeService } from './handshake.service.js';
import { CollabGateway } from './collab.gateway.js';
import { CollabRepository } from './collab.repository.js';
import { PrismaModule } from '../infra/prisma/prisma.module.js';

/**
 * Фича collab: WS-шлюз, проверка handshake и Y.Doc в памяти.
 * Права берём из AccessModule (один источник с HTTP),
 * access-токены — из TokensModule.
 */
@Module({
  imports: [AccessModule, TokensModule, UsersModule, PrismaModule],
  providers: [
    CollabGateway,
    CollabRepository,
    HandshakeService,
    BoardDocumentsService,
  ],
  exports: [CollabRepository],
})
export class CollabModule {}
