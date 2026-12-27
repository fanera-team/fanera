import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { TokensModule } from '../auth/tokens/tokens.module.js';
import { UsersModule } from '../users/users.module.js';
import { AwarenessBatchService } from './awareness/awareness-batch.service.js';
import { BoardDocumentsService } from './updates/board-documents.service.js';
import { AwarenessService } from './awareness/awareness.service.js';
import { HandshakeService } from './handshake.service.js';
import { PresenceService } from './presence/presence.service.js';
import { CollabGateway } from './collab.gateway.js';
import { PrismaModule } from '../infra/prisma/prisma.module.js';
import { RateLimiterService } from './rate-limiter.service.js';
import { CollabRepository } from './collab.repository.js';
import { SyncChunkService } from './updates/sync-chunk.service.js';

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
    PresenceService,
    AwarenessService,
    RateLimiterService,
    SyncChunkService,
    AwarenessBatchService,
  ],
  exports: [CollabRepository],
})
export class CollabModule {}
