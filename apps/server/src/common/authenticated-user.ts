import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

/** Пользователь, которого AccessTokenGuard положил в request. */
export type AuthenticatedUser = { id: string };

export type RequestWithUser = Request & { user?: AuthenticatedUser };

/** Достаёт аутентифицированного пользователя; без него запрос не дошёл бы до guard'а. */
export function requireAuthenticatedUser(
  request: RequestWithUser,
): AuthenticatedUser {
  if (request.user === undefined) throw new UnauthorizedException();
  return request.user;
}
