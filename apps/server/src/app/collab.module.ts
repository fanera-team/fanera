import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AccessModule } from '../access/access.module.js';
import { WsBoardRoleInterceptor } from '../access/ws/ws-board-role.interceptor.js';
import { CoreModule } from '../core/core.module.js';
import { CollabModule } from '../collab/collab.module.js';

/**
 * Роль collab: WebSocket-шлюз и работа с Yjs-документами в памяти (T2-06).
 * Помимо шлюза подключает ядро — /health и /metrics нужны балансировщику.
 * Проверку роли на WS-событиях по `@RequireRole` делает глобальный interceptor.
 */
@Module({
  imports: [CoreModule, AccessModule, CollabModule],
  providers: [
    { provide: APP_INTERCEPTOR, useExisting: WsBoardRoleInterceptor },
  ],
})
export class CollabAppModule {}
