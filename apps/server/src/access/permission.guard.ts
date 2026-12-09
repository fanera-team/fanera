import { uuidSchema, type Role } from '@fanera/contracts';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  requireAuthenticatedUser,
  type RequestWithUser,
} from '../common/authenticated-user.js';
import { validationException } from '../common/validation-error.js';
import { PermissionService } from './permission.service.js';
import {
  ACCESS_SCOPES,
  RequireRole,
  type AccessScope,
} from './require-role.decorator.js';
import { hasRoleAtLeast } from './role-hierarchy.js';

/**
 * Через PermissionService проверяет, хватает ли пользователю роли из @RequireRole.
 * Если для проверки нужны тело запроса, автор записи или данные связанных
 * сущностей, её выполняет сервис соответствующей фичи. Примеры: у копирования
 * доски целевой воркспейс приходит в теле (`targetWorkspaceId`), а в маршруте
 * `/boards/{boardId}/share-links/{linkId}` сервис обязан искать ссылку по паре
 * id, иначе владелец одной доски сможет отозвать ссылку другой.
 *
 * Guard запускается раньше pipe, поэтому UUID из параметров маршрута проверяем
 * здесь: иначе некорректный id попадёт в запрос к БД.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Класс задаёт требования по умолчанию, метод переопределяет их по scope.
    const requirements = this.reflector.getAllAndMerge(RequireRole, [
      context.getClass(),
      context.getHandler(),
    ]);

    if (Object.keys(requirements).length === 0) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const userId = requireAuthenticatedUser(request).id;

    for (const scope of ACCESS_SCOPES) {
      const requiredRole = requirements[scope];
      if (requiredRole === undefined) continue;

      const actualRole = await this.resolveHttpRole(scope, userId, request);
      assertRole(actualRole, requiredRole);
    }

    return true;
  }

  private resolveHttpRole(
    scope: AccessScope,
    userId: string,
    request: Request,
  ): Promise<Role | null> {
    switch (scope) {
      case 'board':
        return this.permissions.getRole(
          userId,
          readUuidParam(request, 'boardId'),
        );
      case 'workspace':
        return this.permissions.getWorkspaceRole(
          userId,
          readUuidParam(request, 'workspaceId'),
        );
      default:
        return unsupportedScope(scope);
    }
  }
}

/** Нет доступа — 404, чтобы не раскрывать существование ресурса. */
function assertRole(actual: Role | null, required: Role): void {
  if (actual === null) throw new NotFoundException();
  if (!hasRoleAtLeast(actual, required)) throw new ForbiddenException();
}

function readUuidParam(
  request: Request,
  name: 'boardId' | 'workspaceId',
): string {
  const parsed = uuidSchema.safeParse(request.params[name]);
  if (!parsed.success) {
    throw validationException(parsed.error.issues, name);
  }
  return parsed.data;
}

/** Добавили новый scope, но забыли ветку в resolveHttpRole — падаем явно. */
function unsupportedScope(scope: never): never {
  throw new Error(`Unsupported access scope: ${String(scope)}`);
}
