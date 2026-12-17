import type { Role, SocketFailureAck } from '@fanera/contracts';
import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Observable, of } from 'rxjs';
import { readRoleRequirements } from '../require-role.decorator.js';
import { hasRoleAtLeast } from '../role-hierarchy.js';

/** Минимум, который нужен от сокета: роль, посчитанная на handshake. */
type WsSocketWithRole = {
  data?: { role?: Role | null };
};

/**
 * Проверяет роль на WS-событии по `@RequireRole({ board })` и отвечает
 * отказом в ack, как ждёт клиент.
 * Роль берём из `socket.data.role` — снимок с handshake, а не из payload.
 */
@Injectable()
export class WsBoardRoleInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const requirements = readRoleRequirements(this.reflector, context);
    if (Object.keys(requirements).length === 0) return next.handle();

    if (requirements.workspace !== undefined) {
      throw new Error('WS access scope "workspace" is not supported');
    }

    const requiredRole = requirements.board;
    if (requiredRole === undefined) return next.handle();

    const socket = context.switchToWs().getClient<WsSocketWithRole>();
    const failure: SocketFailureAck = { ok: false, code: 'FORBIDDEN' };

    return hasRoleAtLeast(socket.data?.role ?? null, requiredRole)
      ? next.handle()
      : of(failure);
  }
}
