import {
  type Me,
  meSchema,
  type UpdateMeBody,
  updateMeBodySchema,
} from '@fanera/contracts';
import {
  Body,
  Controller,
  Get,
  Patch,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { ApiAccessTokenAuth } from '../common/openapi/api-access-token-auth.decorator.js';
import { ApiErrors } from '../common/openapi/api-errors.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { UsersService } from './users.service.js';

@ApiAccessTokenAuth()
@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Профиль текущего пользователя' })
  @ApiOkResponse({ description: 'ок', standardSchema: meSchema })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<Me> {
    return requireProfile(await this.users.findById(user.id));
  }

  @Patch()
  @ApiOperation({
    summary: 'Обновить профиль',
    description:
      'Пока меняется только name. Лишние поля (email, id и др.) отклоняются с 422.',
  })
  @ApiOkResponse({
    description: 'Обновлённый профиль',
    standardSchema: meSchema,
  })
  @ApiErrors(400, 422)
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: updateMeBodySchema }) body: UpdateMeBody,
  ): Promise<Me> {
    return requireProfile(await this.users.updateProfile(user.id, body));
  }
}

/** Токен валиден, а пользователя уже нет — для клиента это 401, а не 404. */
function requireProfile(profile: Me | null): Me {
  if (profile === null) throw new UnauthorizedException();
  return profile;
}
