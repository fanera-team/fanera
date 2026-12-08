import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import {
  requireAuthenticatedUser,
  type AuthenticatedUser,
  type RequestWithUser,
} from '../authenticated-user.js';

export type { AuthenticatedUser } from '../authenticated-user.js';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    requireAuthenticatedUser(
      context.switchToHttp().getRequest<RequestWithUser>(),
    ),
);
