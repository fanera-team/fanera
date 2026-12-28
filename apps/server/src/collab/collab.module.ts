import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { TokensModule } from '../auth/tokens/tokens.module.js';
import { BoardDocumentsService } from './board-documents.service.js';
import { CollabHandshakeService } from './collab-handshake.service.js';
import { CollabGateway } from './collab.gateway.js';
import { CollabStorageModule } from './collab-storage.module.js';
import { RedisSubscriberModule } from '../infra/redis/redis-subscriber.module.js';

/**
 * Фича collab: WS-шлюз, проверка handshake и Y.Doc в памяти.
 * Права берём из AccessModule (один источник с HTTP),
 * access-токены — из TokensModule.
 */
@Module({
  imports: [
    AccessModule,
    TokensModule,
    CollabStorageModule,
    RedisSubscriberModule,
  ],
  providers: [CollabGateway, CollabHandshakeService, BoardDocumentsService],
})
export class CollabModule {}
