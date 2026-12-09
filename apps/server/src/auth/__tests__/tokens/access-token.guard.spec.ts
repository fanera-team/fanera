import { Controller, Get, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../../../configure-app.js';
import { MeController } from '../../../users/me.controller.js';
import { UsersService } from '../../../users/users.service.js';
import { AccessTokenGuard } from '../../tokens/access-token.guard.js';
import { AccessTokenService } from '../../tokens/access-token.service.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';

@Controller('guard-test')
class GuardTestController {
  @Get()
  privateRoute(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @Public()
  @Get('public')
  publicRoute() {
    return { ok: true };
  }
}

describe('Bearer guard and current user', () => {
  const userId = '019ac6a0-75bd-7653-beda-6fb26985a970';
  const tokens = { verify: vi.fn() };
  const users = { findById: vi.fn() };
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GuardTestController, MeController],
      providers: [
        { provide: APP_GUARD, useClass: AccessTokenGuard },
        { provide: AccessTokenService, useValue: tokens },
        { provide: UsersService, useValue: users },
        {
          provide: ConfigService,
          useValue: {
            get: (name: string) =>
              name === 'TRUST_PROXY_HOPS' ? 0 : 'http://localhost:5173',
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => app.close());
  beforeEach(() => vi.resetAllMocks());

  it('закрывает маршрут без Bearer и с недействительным токеном', async () => {
    await request(app.getHttpServer()).get('/api/guard-test').expect(401);
    await request(app.getHttpServer())
      .get('/api/guard-test')
      .set('Authorization', 'Basic credentials')
      .expect(401);
    tokens.verify.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/api/guard-test')
      .set('Authorization', 'Bearer invalid')
      .expect(401);
  });

  it('передаёт подтверждённый userId в обработчик и GET /me', async () => {
    tokens.verify.mockResolvedValue(userId);
    users.findById.mockResolvedValue({
      id: userId,
      email: 'alice@fanera.local',
      name: 'Alice',
      avatarUrl: null,
    });

    const response = await request(app.getHttpServer())
      .get('/api/guard-test')
      .set('Authorization', 'Bearer valid')
      .expect(200);
    expect(response.body).toEqual({ id: userId });
    await request(app.getHttpServer())
      .get('/api/guard-test')
      .set('Authorization', 'bearer valid')
      .expect(200);
    expect(tokens.verify).toHaveBeenCalledWith('valid');

    const profile = await request(app.getHttpServer())
      .get('/api/me')
      .set('Authorization', 'Bearer valid')
      .expect(200);
    expect(profile.body).toMatchObject({
      id: userId,
      email: 'alice@fanera.local',
    });
    expect(users.findById).toHaveBeenCalledWith(userId);
  });

  it('оставляет @Public открытым и не выдаёт удалённый профиль', async () => {
    await request(app.getHttpServer())
      .get('/api/guard-test/public')
      .expect(200);
    tokens.verify.mockResolvedValue(userId);
    users.findById.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/api/me')
      .set('Authorization', 'Bearer valid')
      .expect(401);
  });
});
