import {
  authResponseSchema,
  loginBodySchema,
  registerBodySchema,
  type AuthResponse,
  type LoginBody,
  type RegisterBody,
} from '@fanera/contracts';
import {
  Body,
  Cookies,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
} from '@nestjs/swagger';
import { ApiErrors } from '../../common/openapi/api-errors.decorator.js';
import { REFRESH_COOKIE_AUTH } from '../../common/openapi/security.js';
import type { Response } from 'express';
import { AuthService } from '../auth.service.js';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';
import { OriginGuard } from './origin.guard.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH } from './refresh-cookie.js';
import { REFRESH_TTL_MS } from '../sessions/refresh-session.service.js';

const REFRESH_COOKIE_RESPONSE_HEADERS = {
  'Set-Cookie': {
    description: `${REFRESH_COOKIE_NAME}=<refresh>; HttpOnly; Secure; SameSite=Lax; Path=${REFRESH_COOKIE_PATH}`,
    schema: { type: 'string' },
  },
} as const;

@Public()
@UseGuards(OriginGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @ApiOperation({
    summary: 'Регистрация по email и паролю',
    description: 'Сразу логинит: access-токен в теле, refresh — в cookie.',
  })
  @ApiCreatedResponse({
    description: 'Создан и сразу залогинен',
    standardSchema: authResponseSchema,
    headers: REFRESH_COOKIE_RESPONSE_HEADERS,
  })
  @ApiErrors(400, 403, 409, 422)
  async register(
    @Body({ schema: registerBodySchema }) body: RegisterBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const result = await this.auth.register(body);
    this.setRefreshCookie(response, result.refreshToken);
    return result.body;
  }

  @Post('login')
  @UseGuards(LoginRateLimitGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Вход по email и паролю' })
  @ApiOkResponse({
    description: 'OK',
    standardSchema: authResponseSchema,
    headers: REFRESH_COOKIE_RESPONSE_HEADERS,
  })
  @ApiErrors(400, 401, 403, 422, 429)
  async login(
    @Body({ schema: loginBodySchema }) body: LoginBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const result = await this.auth.login(body);
    this.setRefreshCookie(response, result.refreshToken);
    return result.body;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiSecurity(REFRESH_COOKIE_AUTH)
  @ApiOperation({
    summary: 'Новый access-токен по refresh-cookie',
    description:
      'Тела нет, refresh-токен берётся из cookie `rt`. До вехи 3 без ротации refresh (Р-60).',
  })
  @ApiOkResponse({
    description: 'OK',
    standardSchema: authResponseSchema,
  })
  @ApiErrors(401, 403)
  refresh(
    @Cookies(REFRESH_COOKIE_NAME) token: string | undefined,
  ): Promise<AuthResponse> {
    if (!token) throw new UnauthorizedException();
    return this.auth.refresh(token);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiSecurity(REFRESH_COOKIE_AUTH)
  @ApiOperation({ summary: 'Выход из текущей сессии' })
  @ApiNoContentResponse({ description: 'Сессия завершена' })
  @ApiErrors(403)
  async logout(
    @Cookies(REFRESH_COOKIE_NAME) token: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    if (token) await this.auth.logout(token);
    response.clearCookie(REFRESH_COOKIE_NAME, { path: REFRESH_COOKIE_PATH });
  }

  private setRefreshCookie(response: Response, token: string): void {
    response.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
      maxAge: REFRESH_TTL_MS,
    });
  }
}
