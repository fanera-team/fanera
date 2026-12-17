import type { Role } from '@fanera/contracts';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AccessTokenGuard } from '../../auth/http/access-token.guard.js';
import { AccessTokenService } from '../../auth/tokens/access-token.service.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { configureApp } from '../../configure-app.js';
import { PermissionGuard } from '../http/permission.guard.js';
import { PermissionService } from '../permission.service.js';
import { RequireRole } from '../require-role.decorator.js';

@Controller('permission-test')
class PermissionTestController {
  @Get('board/:boardId')
  @RequireRole({ board: 'editor' })
  board() {
    return { ok: true };
  }

  @Get('workspace/:workspaceId')
  @RequireRole({ workspace: 'viewer' })
  workspace() {
    return { ok: true };
  }

  @Get('combined/:boardId/:workspaceId')
  @RequireRole({ board: 'viewer', workspace: 'editor' })
  combined() {
    return { ok: true };
  }

  @Public()
  @Get('open')
  open() {
    return { ok: true };
  }
}

@RequireRole({ workspace: 'viewer' })
@Controller('permission-class-test')
class ClassRequirementController {
  @Get('both/:boardId/:workspaceId')
  @RequireRole({ board: 'editor' })
  both() {
    return { ok: true };
  }

  @Get('override/:workspaceId')
  @RequireRole({ workspace: 'editor' })
  override() {
    return { ok: true };
  }
}

describe('PermissionGuard', () => {
  const userId = '019ac6a0-75bd-7653-beda-6fb26985a970';
  const boardId = '019ac6a0-75bd-7653-beda-6fb26985a971';
  const workspaceId = '019ac6a0-75bd-7653-beda-6fb26985a972';
  const tokens = { verify: vi.fn<(token: string) => Promise<string | null>>() };
  const permissions = {
    getRole: vi.fn<(userId: string, boardId: string) => Promise<Role | null>>(),
    getWorkspaceRole:
      vi.fn<(userId: string, workspaceId: string) => Promise<Role | null>>(),
  };
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PermissionTestController, ClassRequirementController],
      providers: [
        { provide: APP_GUARD, useClass: AccessTokenGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
        { provide: AccessTokenService, useValue: tokens },
        { provide: PermissionService, useValue: permissions },
        {
          provide: ConfigService,
          useValue: {
            get: (name: string) => {
              const env = {
                TRUST_PROXY_HOPS: 0,
                WEB_ORIGIN: 'http://localhost:5173',
              };
              if (!(name in env)) {
                throw new Error(`Unexpected config key: ${name}`);
              }
              return env[name as keyof typeof env];
            },
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => app.close());

  beforeEach(() => {
    vi.resetAllMocks();
    tokens.verify.mockResolvedValue(userId);
  });

  it('пропускает маршрут без требований к роли', async () => {
    await request(app.getHttpServer())
      .get('/api/permission-test/open')
      .expect(200);
    expect(permissions.getRole).not.toHaveBeenCalled();
    expect(permissions.getWorkspaceRole).not.toHaveBeenCalled();
  });

  it('возвращает 401 без аутентификации', async () => {
    await request(app.getHttpServer())
      .get(`/api/permission-test/board/${boardId}`)
      .expect(401);
    expect(permissions.getRole).not.toHaveBeenCalled();
  });

  it('возвращает 422 на невалидный id до запроса в БД', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/permission-test/board/not-a-uuid')
      .set('Authorization', 'Bearer valid')
      .expect(422);

    expect(response.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: [{ field: 'boardId' }],
    });
    expect(permissions.getRole).not.toHaveBeenCalled();
  });

  it('404 — доступа нет, 403 — роли не хватает, 200 — роли достаточно', async () => {
    const url = `/api/permission-test/board/${boardId}`;
    const auth = { Authorization: 'Bearer valid' };

    permissions.getRole.mockResolvedValueOnce(null);
    await request(app.getHttpServer()).get(url).set(auth).expect(404);

    permissions.getRole.mockResolvedValueOnce('viewer');
    await request(app.getHttpServer()).get(url).set(auth).expect(403);

    permissions.getRole.mockResolvedValueOnce('editor');
    await request(app.getHttpServer()).get(url).set(auth).expect(200);

    permissions.getRole.mockResolvedValueOnce('owner');
    await request(app.getHttpServer()).get(url).set(auth).expect(200);
  });

  it('проверяет несколько требований одного маршрута по порядку scope', async () => {
    const url = `/api/permission-test/combined/${boardId}/${workspaceId}`;
    const auth = { Authorization: 'Bearer valid' };
    permissions.getRole.mockResolvedValue('viewer');

    permissions.getWorkspaceRole.mockResolvedValueOnce('viewer');
    await request(app.getHttpServer()).get(url).set(auth).expect(403);
    expect(permissions.getRole).toHaveBeenCalledWith(userId, boardId);
    expect(permissions.getWorkspaceRole).toHaveBeenCalledWith(
      userId,
      workspaceId,
    );

    permissions.getWorkspaceRole.mockResolvedValueOnce('editor');
    await request(app.getHttpServer()).get(url).set(auth).expect(200);

    permissions.getRole.mockResolvedValueOnce(null);
    await request(app.getHttpServer()).get(url).set(auth).expect(404);
  });

  it('останавливается на первом непрошедшем scope, не проверяя остальные', async () => {
    const url = `/api/permission-test/combined/${boardId}/${workspaceId}`;
    const auth = { Authorization: 'Bearer valid' };
    permissions.getRole.mockResolvedValueOnce(null);

    await request(app.getHttpServer()).get(url).set(auth).expect(404);

    expect(permissions.getRole).toHaveBeenCalledWith(userId, boardId);
    // 'board' идёт первым в ACCESS_SCOPES: после отказа воркспейс не проверяем.
    expect(permissions.getWorkspaceRole).not.toHaveBeenCalled();
  });

  it('объединяет требования класса и метода, метод переопределяет scope', async () => {
    const auth = { Authorization: 'Bearer valid' };
    const bothUrl = `/api/permission-class-test/both/${boardId}/${workspaceId}`;
    permissions.getRole.mockResolvedValue('editor');

    // Требование класса обязательно: без роли воркспейса — 404.
    permissions.getWorkspaceRole.mockResolvedValueOnce(null);
    await request(app.getHttpServer()).get(bothUrl).set(auth).expect(404);
    expect(permissions.getRole).toHaveBeenCalledWith(userId, boardId);
    expect(permissions.getWorkspaceRole).toHaveBeenCalledWith(
      userId,
      workspaceId,
    );

    permissions.getWorkspaceRole.mockResolvedValueOnce('viewer');
    await request(app.getHttpServer()).get(bothUrl).set(auth).expect(200);

    // Метод переопределяет требование класса для того же scope.
    const overrideUrl = `/api/permission-class-test/override/${workspaceId}`;
    permissions.getWorkspaceRole.mockResolvedValueOnce('viewer');
    await request(app.getHttpServer()).get(overrideUrl).set(auth).expect(403);
    permissions.getWorkspaceRole.mockResolvedValueOnce('editor');
    await request(app.getHttpServer()).get(overrideUrl).set(auth).expect(200);
  });

  it('проверяет роль воркспейса по workspaceId', async () => {
    const url = `/api/permission-test/workspace/${workspaceId}`;
    const auth = { Authorization: 'Bearer valid' };

    permissions.getWorkspaceRole.mockResolvedValueOnce(null);
    await request(app.getHttpServer()).get(url).set(auth).expect(404);

    permissions.getWorkspaceRole.mockResolvedValueOnce('viewer');
    const response = await request(app.getHttpServer())
      .get(url)
      .set(auth)
      .expect(200);
    expect(response.body).toEqual({ ok: true });
    expect(permissions.getWorkspaceRole).toHaveBeenCalledWith(
      userId,
      workspaceId,
    );
  });
});
