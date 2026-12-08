import { type Me, meSchema } from '@fanera/contracts';
import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { ApiAccessTokenAuth } from '../common/openapi/api-access-token-auth.decorator.js';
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
    const profile = await this.users.findById(user.id);
    if (profile === null) throw new UnauthorizedException();
    return profile;
  }
}
