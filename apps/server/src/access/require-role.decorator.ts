import type { Role } from '@fanera/contracts';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

/**
 * Области, где у пользователя есть роль: источники членства, а не сущности.
 * Порядок массива — порядок проверок и короткого замыкания.
 *
 * В HTTP имя scope связано с именем параметра маршрута: 'board' читает `:boardId`,
 * 'workspace' — `:workspaceId` (PermissionGuard проверяет его как UUID до
 * запроса в БД). Маршрут с параметром другого имени (например, `:id`) получит
 * 422, а не проверку роли. В WS событие привязано к одной доске из handshake,
 * поэтому WsBoardRoleInterceptor сверяет scope 'board' с `socket.data.role`.
 */
export const ACCESS_SCOPES = ['board', 'workspace'] as const;

export type AccessScope = (typeof ACCESS_SCOPES)[number];

/**
 * Статические требования маршрута или WS-события.
 * Одна запись на вызов: несколько декораторов с одним ключом перезаписывают друг друга.
 */
export type RoleRequirements = Partial<Record<AccessScope, Role>>;

/** Нужна минимум указанная роль на каждом из перечисленных ресурсов. */
export const RequireRole = Reflector.createDecorator<RoleRequirements>();

/** Требования класса и метода вместе: метод переопределяет класс по scope. */
export function readRoleRequirements(
  reflector: Reflector,
  context: ExecutionContext,
): RoleRequirements {
  return reflector.getAllAndMerge(RequireRole, [
    context.getClass(),
    context.getHandler(),
  ]);
}
