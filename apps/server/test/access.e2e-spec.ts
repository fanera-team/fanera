import type { Role } from '@fanera/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PermissionService } from '../src/access/permission.service.js';
import { ApiModule } from '../src/app/api.module.js';
import { AccessTokenService } from '../src/auth/tokens/access-token.service.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';

// Настоящий Postgres: проверяем max(воркспейс, доска, ссылки) на реальных строках.
const EMAIL_DOMAIN = '@access.e2e.test';
const redis = { ping: vi.fn<() => Promise<void>>() };

describe('Access (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let permissions: PermissionService;
  let accessTokens: AccessTokenService;

  beforeAll(async () => {
    redis.ping.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({ imports: [ApiModule] })
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    permissions = app.get(PermissionService);
    accessTokens = app.get(AccessTokenService);
  });

  afterEach(async () => {
    // Порядок важен из-за FK: ссылки → участники доски → доски → воркспейсы → пользователи.
    const user = { email: { endsWith: EMAIL_DOMAIN } };

    await prisma.boardLinkMember.deleteMany({ where: { user } });
    await prisma.shareLink.deleteMany({ where: { creator: user } });
    await prisma.boardMember.deleteMany({ where: { user } });
    await prisma.board.deleteMany({ where: { owner: user } });
    await prisma.workspaceMember.deleteMany({
      where: { OR: [{ user }, { workspace: { owner: user } }] },
    });
    await prisma.workspace.deleteMany({ where: { owner: user } });
    await prisma.user.deleteMany({ where: user });
  });

  afterAll(async () => app.close());

  async function createUser(name: string) {
    const user = await prisma.user.create({
      data: { email: `${randomUUID()}${EMAIL_DOMAIN}`, name },
    });
    const authorization = `Bearer ${await accessTokens.issue(user.id)}`;
    return { ...user, authorization };
  }

  async function createWorkspace(
    ownerId: string,
    members: { userId: string; role: Role }[] = [],
  ) {
    const workspace = await prisma.workspace.create({
      data: { name: 'Команда', ownerId },
    });
    await prisma.workspaceMember.create({
      data: { workspaceId: workspace.id, userId: ownerId, role: 'owner' },
    });
    for (const member of members) {
      await prisma.workspaceMember.create({
        data: { workspaceId: workspace.id, ...member },
      });
    }
    return workspace;
  }

  async function createBoard(workspaceId: string, ownerId: string) {
    const board = await prisma.board.create({
      data: { workspaceId, ownerId, title: 'Доска' },
    });
    await prisma.boardMember.create({
      data: { boardId: board.id, userId: ownerId, role: 'owner' },
    });
    return board;
  }

  it('AC-1.2: viewer воркспейса получает 403, editor проходит дальше', async () => {
    const owner = await createUser('Owner');
    const viewer = await createUser('Viewer');
    const editor = await createUser('Editor');
    const workspace = await createWorkspace(owner.id, [
      { userId: viewer.id, role: 'viewer' },
      { userId: editor.id, role: 'editor' },
    ]);
    const body = { title: 'Новая доска' };

    await request(app.getHttpServer())
      .post(`/api/workspaces/${workspace.id}/boards`)
      .set('Authorization', viewer.authorization)
      .send(body)
      .expect(403);

    // Эндпоинт ещё не реализован (#68), но guard editor пропускает.
    await request(app.getHttpServer())
      .post(`/api/workspaces/${workspace.id}/boards`)
      .set('Authorization', editor.authorization)
      .send(body)
      .expect(501);
  });

  it('не раскрывает чужой воркспейс и закрывает запросы без токена', async () => {
    const owner = await createUser('Owner');
    const stranger = await createUser('Stranger');
    const workspace = await createWorkspace(owner.id);

    await request(app.getHttpServer())
      .post(`/api/workspaces/${workspace.id}/boards`)
      .set('Authorization', stranger.authorization)
      .send({ title: 'Новая доска' })
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/workspaces/${workspace.id}/boards`)
      .set('Authorization', stranger.authorization)
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/workspaces/${workspace.id}/boards`)
      .send({ title: 'Новая доска' })
      .expect(401);
  });

  it('возвращает 422 на невалидный id до запроса в БД', async () => {
    const user = await createUser('User');

    const response = await request(app.getHttpServer())
      .get('/api/boards/not-a-uuid')
      .set('Authorization', user.authorization)
      .expect(422);

    expect(response.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: [{ field: 'boardId' }],
    });
  });

  it('считает итоговую роль как максимум из трёх источников (Р-14)', async () => {
    const owner = await createUser('Owner');
    const workspaceViewer = await createUser('Workspace viewer');
    const workspaceViewerByLink = await createUser('Workspace viewer by link');
    const boardEditor = await createUser('Board editor');
    const linkOnly = await createUser('Link only');
    const stranger = await createUser('Stranger');

    const workspace = await createWorkspace(owner.id, [
      { userId: workspaceViewer.id, role: 'viewer' },
      { userId: workspaceViewerByLink.id, role: 'viewer' },
    ]);
    const board = await createBoard(workspace.id, owner.id);

    await prisma.boardMember.create({
      data: { boardId: board.id, userId: boardEditor.id, role: 'editor' },
    });

    const link = await prisma.shareLink.create({
      data: {
        boardId: board.id,
        tokenHash: randomBytes(16),
        role: 'editor',
        createdBy: owner.id,
      },
    });
    await prisma.boardLinkMember.create({
      data: { linkId: link.id, userId: linkOnly.id, boardId: board.id },
    });
    await prisma.boardLinkMember.create({
      data: {
        linkId: link.id,
        userId: workspaceViewerByLink.id,
        boardId: board.id,
      },
    });

    await expect(permissions.getRole(owner.id, board.id)).resolves.toBe(
      'owner',
    );
    // Два источника с разной силой: должно победить max, а не первый ненулевой.
    await expect(
      permissions.getRole(workspaceViewerByLink.id, board.id),
    ).resolves.toBe('editor');
    await expect(
      permissions.getRole(workspaceViewer.id, board.id),
    ).resolves.toBe('viewer');
    await expect(permissions.getRole(boardEditor.id, board.id)).resolves.toBe(
      'editor',
    );
    await expect(permissions.getRole(linkOnly.id, board.id)).resolves.toBe(
      'editor',
    );
    await expect(
      permissions.getRole(stranger.id, board.id),
    ).resolves.toBeNull();

    // Истёкшая ссылка закрывает только новые входы, а не доступ уже вошедших.
    await prisma.shareLink.update({
      where: { id: link.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(permissions.getRole(linkOnly.id, board.id)).resolves.toBe(
      'editor',
    );

    // Отзыв ссылки убирает этот источник, но другие источники не трогает.
    await prisma.shareLink.update({
      where: { id: link.id },
      data: { revokedAt: new Date() },
    });
    await expect(
      permissions.getRole(linkOnly.id, board.id),
    ).resolves.toBeNull();
    await expect(
      permissions.getRole(workspaceViewer.id, board.id),
    ).resolves.toBe('viewer');
    // После отзыва ссылки у пользователя остаётся другой источник.
    await expect(
      permissions.getRole(workspaceViewerByLink.id, board.id),
    ).resolves.toBe('viewer');
  });

  it('выбирает сильнейшую роль, а не приоритет источника (Р-14)', async () => {
    const owner = await createUser('Owner');
    const workspaceEditor = await createUser('Workspace editor');
    const boardEditor = await createUser('Board editor');

    const workspace = await createWorkspace(owner.id, [
      { userId: workspaceEditor.id, role: 'editor' },
      { userId: boardEditor.id, role: 'viewer' },
    ]);
    const board = await createBoard(workspace.id, owner.id);

    await prisma.boardMember.create({
      data: { boardId: board.id, userId: workspaceEditor.id, role: 'viewer' },
    });
    await prisma.boardMember.create({
      data: { boardId: board.id, userId: boardEditor.id, role: 'editor' },
    });

    // Воркспейс сильнее доски: приоритет «доска → воркспейс» вернул бы viewer.
    await expect(
      permissions.getRole(workspaceEditor.id, board.id),
    ).resolves.toBe('editor');
    // Доска сильнее воркспейса: приоритет «воркспейс → доска» вернул бы viewer.
    await expect(permissions.getRole(boardEditor.id, board.id)).resolves.toBe(
      'editor',
    );
  });

  it('сохраняет явную роль на доске после отзыва ссылки (Р-42)', async () => {
    const owner = await createUser('Owner');
    const viewer = await createUser('Board viewer');
    const workspace = await createWorkspace(owner.id);
    const board = await createBoard(workspace.id, owner.id);

    await prisma.boardMember.create({
      data: { boardId: board.id, userId: viewer.id, role: 'viewer' },
    });
    const link = await prisma.shareLink.create({
      data: {
        boardId: board.id,
        tokenHash: randomBytes(32),
        role: 'editor',
        createdBy: owner.id,
      },
    });
    await prisma.boardLinkMember.create({
      data: { linkId: link.id, userId: viewer.id, boardId: board.id },
    });

    await expect(permissions.getRole(viewer.id, board.id)).resolves.toBe(
      'editor',
    );

    await prisma.shareLink.update({
      where: { id: link.id },
      data: { revokedAt: new Date() },
    });

    await expect(permissions.getRole(viewer.id, board.id)).resolves.toBe(
      'viewer',
    );
  });

  it('не даёт роли на доске, которая лежит в корзине', async () => {
    const owner = await createUser('Owner');
    const viewer = await createUser('Viewer');
    const workspace = await createWorkspace(owner.id, [
      { userId: viewer.id, role: 'viewer' },
    ]);
    const board = await createBoard(workspace.id, owner.id);

    const link = await prisma.shareLink.create({
      data: {
        boardId: board.id,
        tokenHash: randomBytes(16),
        role: 'editor',
        createdBy: owner.id,
      },
    });
    await prisma.boardLinkMember.create({
      data: { linkId: link.id, userId: viewer.id, boardId: board.id },
    });

    await prisma.board.update({
      where: { id: board.id },
      data: { deletedAt: new Date() },
    });

    await expect(permissions.getRole(viewer.id, board.id)).resolves.toBeNull();

    await request(app.getHttpServer())
      .get(`/api/boards/${board.id}`)
      .set('Authorization', viewer.authorization)
      .expect(404);
  });

  it('проверяет доступ к доске через HTTP-маршрут', async () => {
    const owner = await createUser('Owner');
    const stranger = await createUser('Stranger');
    const workspace = await createWorkspace(owner.id);
    const board = await createBoard(workspace.id, owner.id);

    await request(app.getHttpServer())
      .get(`/api/boards/${board.id}`)
      .set('Authorization', owner.authorization)
      .expect(501);

    await request(app.getHttpServer())
      .get(`/api/boards/${board.id}`)
      .set('Authorization', stranger.authorization)
      .expect(404);
  });

  it('не даёт роли из удалённого воркспейса', async () => {
    const owner = await createUser('Owner');
    const viewer = await createUser('Viewer');
    const workspace = await createWorkspace(owner.id, [
      { userId: viewer.id, role: 'viewer' },
    ]);
    const board = await createBoard(workspace.id, owner.id);
    await prisma.boardMember.create({
      data: { boardId: board.id, userId: viewer.id, role: 'editor' },
    });

    await prisma.workspace.update({
      where: { id: workspace.id },
      data: { deletedAt: new Date() },
    });

    await expect(
      permissions.getWorkspaceRole(viewer.id, workspace.id),
    ).resolves.toBeNull();
    await expect(permissions.getRole(viewer.id, board.id)).resolves.toBeNull();
  });
});
