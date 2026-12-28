import {
  type ConnectErrorCode,
  type Role,
  uuidSchema,
} from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PermissionService } from '../access/permission.service.js';
import { AccessTokenService } from '../auth/tokens/access-token.service.js';
import type { Env } from '../config/env.schema.js';
import { UsersService } from '../users/users.service.js';

/**
 * Данные handshake, которые нужны для проверки. Структурный тип, а не
 * socket.io Handshake: сервис проверяется без сокета.
 */
export type CollabHandshake = {
  auth: Record<string, unknown>;
  query: Record<string, string | string[] | undefined>;
  headers: { origin?: string };
};

export type CollabConnectResult = {
  userId: string;
  boardId: string;
  role: Role;
  name: string;
  avatarUrl: string | null;
};

/** Ожидаемый отказ подключения: код уходит клиенту в `connect_error.data`. */
export class CollabConnectError extends Error {
  constructor(readonly code: ConnectErrorCode) {
    super(code);
    this.name = 'CollabConnectError';
  }
}

/**
 * Проверка подключения к доске: Origin, JWT, boardId и роль.
 * Роль считается один раз на handshake; на событиях шлюз берёт её
 * из socket.data (deep-dive §6). Пересчёт при смене прав — #92.
 */
@Injectable()
export class HandshakeService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly tokens: AccessTokenService,
    private readonly permissions: PermissionService,
    private readonly users: UsersService,
  ) {}

  async authenticate(handshake: CollabHandshake): Promise<CollabConnectResult> {
    if (
      handshake.headers.origin !==
      this.config.get('WEB_ORIGIN', { infer: true })
    ) {
      throw new CollabConnectError('FORBIDDEN');
    }

    const token = handshake.auth.token;
    if (typeof token !== 'string') {
      throw new CollabConnectError('UNAUTHORIZED');
    }

    const userId = await this.tokens.verify(token);
    if (userId === null) throw new CollabConnectError('UNAUTHORIZED');

    const boardId = uuidSchema.safeParse(handshake.query.boardId);
    if (!boardId.success) throw new CollabConnectError('INVALID_REQUEST');

    const role = await this.permissions.getRole(userId, boardId.data);
    if (role === null) throw new CollabConnectError('NOT_FOUND');

    const user = await this.users.findById(userId);
    if (user === null) throw new CollabConnectError('NOT_FOUND');

    return {
      userId,
      boardId: boardId.data,
      role,
      name: user.name,
      avatarUrl: user.avatarUrl,
    };
  }
}
