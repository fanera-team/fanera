import { Module } from '@nestjs/common';
import { AccessTokenService } from './access-token.service.js';

/**
 * Access-токены без HTTP-контроллеров auth: сервис нужен и роли api,
 * и collab-шлюзу. Импортировать сюда AuthModule нельзя — вместе с ним
 * на порту collab появятся REST-маршруты.
 */
@Module({
  providers: [AccessTokenService],
  exports: [AccessTokenService],
})
export class TokensModule {}
