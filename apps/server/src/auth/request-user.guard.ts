import { uuidSchema } from '@fanera/contracts';
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

export type AuthenticatedRequest = {
  user: { id: string };
};

/**
 * Временный guard до #34: проверяет, что сервер уже установил `request.user`.
 *
 * TODO(#34): удалить этот guard и `@UseGuards` в контроллерах, когда проверка
 * access-токена начнёт заполнять `request.user` и отклонять запросы без него.
 */
@Injectable()
export class RequestUserGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: { id?: unknown } }>();

    if (!uuidSchema.safeParse(user?.id).success) {
      throw new UnauthorizedException();
    }

    return true;
  }
}
