import { boardSchema, type Role } from '@fanera/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PermissionService } from '../src/access/permission.service.js';
import { ApiModule } from '../src/app/api.module.js';
import { AccessTokenService } from '../src/auth/tokens/access-token.service.js';
import { BoardsRepository } from '../src/boards/boards.repository.js';
import { BoardsService } from '../src/boards/boards.service.js';
import { IdempotencyRepository } from '../src/common/idempotency/idempotency.repository.js';
import { IdempotencyService } from '../src/common/idempotency/idempotency.service.js';
import { configureApp } from '../src/configure-app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';

// Настоящий Postgres: проверяем транзакцию создания, идемпотентность и keyset-пагинацию.
const redis = { ping: vi.fn<() => Promise<void>>() };
const EMAIL_DOMAIN = '@boards.e2e.test';

class FailingRepository extends BoardsRepository {
  override async create(
    tx: Prisma.TransactionClient,
    params: { workspaceId: string; title: string; ownerId: string },
  ): Promise<never> {
    await super.create(tx, params);
    throw new Error('boom');
  }
}

describe('Boards (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let service: BoardsService;
  let permissions: PermissionService;
  let accessTokens: AccessTokenService;

  beforeAll(async () => {
    redis.ping.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({
      imports: [ApiModule],
    })
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    service = app.get(BoardsService);
    permissions = app.get(PermissionService);
    accessTokens = app.get(AccessTokenService);
  });

  afterEach(async () => {
    // Порядок важен из-за FK: ссылки → участники доски → доски → ключи → воркспейсы → пользователи.
    const user = { email: { endsWith: EMAIL_DOMAIN } };

    await prisma.boardLinkMember.deleteMany({ where: { user } });
    await prisma.shareLink.deleteMany({ where: { creator: user } });
    await prisma.boardMember.deleteMany({ where: { user } });
    await prisma.board.deleteMany({ where: { owner: user } });
    await prisma.idempotencyKey.deleteMany({ where: { user } });
    await prisma.workspaceMember.deleteMany({
      where: { OR: [{ user }, { workspace: { owner: user } }] },
    });
    await prisma.workspace.deleteMany({ where: { owner: user } });
    await prisma.user.deleteMany({ where: user });
  });

  afterAll(async () => {
    await app.close();
  });

  async function createUser(name = 'User') {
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

  async function createBoard(
    workspaceId: string,
    ownerId: string,
    title = 'Доска',
  ) {
    const board = await prisma.board.create({
      data: { workspaceId, ownerId, title },
    });
    await prisma.boardMember.create({
      data: { boardId: board.id, userId: ownerId, role: 'owner' },
    });

    return board;
  }

  function postBoard(
    authorization: string,
    workspaceId: string,
    body: object,
    key?: string,
  ) {
    const http = request(app.getHttpServer())
      .post(`/api/workspaces/${workspaceId}/boards`)
      .set('Authorization', authorization);

    if (key) http.set('Idempotency-Key', key);

    return http.send(body);
  }

  function getBoard(authorization: string, boardId: string) {
    return request(app.getHttpServer())
      .get(`/api/boards/${boardId}`)
      .set('Authorization', authorization);
  }

  function patchBoard(authorization: string, boardId: string, body: object) {
    return request(app.getHttpServer())
      .patch(`/api/boards/${boardId}`)
      .set('Authorization', authorization)
      .send(body);
  }

  function listBoards(authorization: string, workspaceId: string, query = '') {
    return request(app.getHttpServer())
      .get(`/api/workspaces/${workspaceId}/boards${query}`)
      .set('Authorization', authorization);
  }

  describe('создание', () => {
    it('AC-1.1: создаёт доску и членство owner в одной транзакции', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);

      const response = await postBoard(user.authorization, workspace.id, {
        title: '  План  ',
      }).expect(201);

      expect(boardSchema.safeParse(response.body).success).toBe(true);
      expect(response.body).toMatchObject({
        title: 'План',
        workspaceId: workspace.id,
        myRole: 'owner',
      });
      expect(response.body).not.toHaveProperty('collab');

      const stored = await prisma.board.findUnique({
        where: { id: response.body.id },
        include: { members: true },
      });
      expect(stored?.ownerId).toBe(user.id);
      expect(stored?.members).toEqual([
        expect.objectContaining({ userId: user.id, role: 'owner' }),
      ]);
      await expect(
        permissions.getRole(user.id, response.body.id),
      ).resolves.toBe('owner');

      // Доска видна в каталоге и открывается по GET с тем же паспортом.
      const list = await listBoards(user.authorization, workspace.id).expect(
        200,
      );
      expect(list.body.items.map((item: { id: string }) => item.id)).toEqual([
        response.body.id,
      ]);
      expect(list.body.nextCursor).toBeNull();

      const get = await getBoard(user.authorization, response.body.id).expect(
        200,
      );
      expect(get.body).toEqual(response.body);
    });

    it('AC-1.2: viewer получает 403, чужой — 404, без токена — 401', async () => {
      const owner = await createUser('Owner');
      const viewer = await createUser('Viewer');
      const stranger = await createUser('Stranger');
      const workspace = await createWorkspace(owner.id, [
        { userId: viewer.id, role: 'viewer' },
      ]);
      const body = { title: 'Новая доска' };

      await postBoard(viewer.authorization, workspace.id, body).expect(403);
      await postBoard(stranger.authorization, workspace.id, body).expect(404);
      await request(app.getHttpServer())
        .post(`/api/workspaces/${workspace.id}/boards`)
        .send(body)
        .expect(401);
    });

    it('AC-1.3: параллельные запросы с одним ключом создают одну доску', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const key = randomUUID();

      const [first, second] = await Promise.all([
        postBoard(
          user.authorization,
          workspace.id,
          { title: 'Пара' },
          key,
        ).expect(201),
        postBoard(
          user.authorization,
          workspace.id,
          { title: 'Пара' },
          key,
        ).expect(201),
      ]);

      expect(second.body).toEqual(first.body);
      expect(
        await prisma.board.count({ where: { workspaceId: workspace.id } }),
      ).toBe(1);
    });

    it('AC-1.4: повтор с тем же ключом после потерянного ответа возвращает ту же доску', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const key = randomUUID();

      const first = await postBoard(
        user.authorization,
        workspace.id,
        { title: 'Повтор' },
        key,
      ).expect(201);
      const second = await postBoard(
        user.authorization,
        workspace.id,
        { title: 'Повтор' },
        key,
      ).expect(201);

      expect(second.body).toEqual(first.body);
      expect(
        await prisma.board.count({ where: { workspaceId: workspace.id } }),
      ).toBe(1);
    });

    it('тот же ключ с другим телом возвращает 422', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const key = randomUUID();

      await postBoard(
        user.authorization,
        workspace.id,
        { title: 'Первая' },
        key,
      ).expect(201);
      const response = await postBoard(
        user.authorization,
        workspace.id,
        { title: 'Вторая' },
        key,
      ).expect(422);

      expect(response.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    });

    it('отклоняет Idempotency-Key, который не является UUID', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);

      const response = await postBoard(
        user.authorization,
        workspace.id,
        { title: 'Ключ' },
        'not-a-uuid',
      ).expect(422);

      expect(response.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'Idempotency-Key' }],
      });
    });

    it('один ключ у разных пользователей создаёт разные доски', async () => {
      const owner = await createUser('Owner');
      const editor = await createUser('Editor');
      const workspace = await createWorkspace(owner.id, [
        { userId: editor.id, role: 'editor' },
      ]);
      const key = randomUUID();

      const first = await postBoard(
        owner.authorization,
        workspace.id,
        { title: 'Доска' },
        key,
      ).expect(201);
      const second = await postBoard(
        editor.authorization,
        workspace.id,
        { title: 'Доска' },
        key,
      ).expect(201);

      expect(second.body.id).not.toBe(first.body.id);
      expect(
        await prisma.board.count({ where: { workspaceId: workspace.id } }),
      ).toBe(2);
    });

    it('откатывает транзакцию при ошибке и разрешает повтор с тем же ключом', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const key = randomUUID();
      const failing = new BoardsService(
        new FailingRepository(prisma),
        permissions,
        new IdempotencyService(prisma, new IdempotencyRepository()),
      );

      await expect(
        failing.create(user.id, workspace.id, { title: 'Broken' }, key),
      ).rejects.toThrow('boom');

      expect(
        await prisma.board.count({ where: { workspaceId: workspace.id } }),
      ).toBe(0);
      expect(
        await prisma.boardMember.count({ where: { userId: user.id } }),
      ).toBe(0);
      expect(
        await prisma.idempotencyKey.count({ where: { userId: user.id } }),
      ).toBe(0);

      // Ключ откатился вместе с транзакцией: повтор создаёт доску заново.
      const created = await service.create(
        user.id,
        workspace.id,
        { title: 'Broken' },
        key,
      );

      expect(
        await prisma.board.count({ where: { workspaceId: workspace.id } }),
      ).toBe(1);
      expect(
        await prisma.boardMember.count({ where: { userId: user.id } }),
      ).toBe(1);

      const replay = await service.create(
        user.id,
        workspace.id,
        { title: 'Broken' },
        key,
      );

      expect(replay).toEqual(created);
      expect(
        await prisma.idempotencyKey.count({ where: { userId: user.id } }),
      ).toBe(1);
    });

    it('отклоняет невалидное тело', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);

      const blank = await postBoard(user.authorization, workspace.id, {
        title: '   ',
      }).expect(422);
      expect(blank.body).toMatchObject({ code: 'VALIDATION_ERROR' });

      const extra = await postBoard(user.authorization, workspace.id, {
        title: 'Доска',
        ownerId: randomUUID(),
      }).expect(422);
      expect(extra.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    });
  });

  describe('получение', () => {
    it('участник видит свою итоговую роль в myRole', async () => {
      const owner = await createUser('Owner');
      const member = await createUser('Member');
      const workspace = await createWorkspace(owner.id, [
        { userId: member.id, role: 'viewer' },
      ]);
      const board = await createBoard(workspace.id, owner.id, 'Общая');
      await prisma.boardMember.create({
        data: { boardId: board.id, userId: member.id, role: 'editor' },
      });

      const response = await getBoard(member.authorization, board.id).expect(
        200,
      );

      expect(boardSchema.safeParse(response.body).success).toBe(true);
      expect(response.body).toMatchObject({
        id: board.id,
        workspaceId: workspace.id,
        title: 'Общая',
        myRole: 'editor',
      });
      await expect(permissions.getRole(member.id, board.id)).resolves.toBe(
        'editor',
      );
    });
  });

  describe('переименование', () => {
    it('editor и owner переименовывают доску', async () => {
      const owner = await createUser('Owner');
      const editor = await createUser('Editor');
      const workspace = await createWorkspace(owner.id, [
        { userId: editor.id, role: 'editor' },
      ]);
      const board = await createBoard(workspace.id, owner.id, 'Старое');

      const byEditor = await patchBoard(editor.authorization, board.id, {
        title: '  Новое  ',
      }).expect(200);
      expect(byEditor.body).toMatchObject({ title: 'Новое', myRole: 'editor' });
      expect(byEditor.body).not.toHaveProperty('collab');

      const byOwner = await patchBoard(owner.authorization, board.id, {
        title: 'Ещё новее',
      }).expect(200);
      expect(byOwner.body).toMatchObject({
        title: 'Ещё новее',
        myRole: 'owner',
      });

      await expect(
        prisma.board.findUnique({ where: { id: board.id } }),
      ).resolves.toMatchObject({ title: 'Ещё новее' });
    });

    it('viewer получает 403, доска в корзине — 404', async () => {
      const owner = await createUser('Owner');
      const viewer = await createUser('Viewer');
      const workspace = await createWorkspace(owner.id, [
        { userId: viewer.id, role: 'viewer' },
      ]);
      const board = await createBoard(workspace.id, owner.id);

      await patchBoard(viewer.authorization, board.id, {
        title: 'Нельзя',
      }).expect(403);

      await prisma.board.update({
        where: { id: board.id },
        data: { deletedAt: new Date() },
      });

      await patchBoard(owner.authorization, board.id, {
        title: 'Удалённая',
      }).expect(404);
    });

    it('отклоняет пустое название и лишние поля', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const board = await createBoard(workspace.id, user.id);

      await patchBoard(user.authorization, board.id, { title: '  ' }).expect(
        422,
      );
      await patchBoard(user.authorization, board.id, {
        title: 'Доска',
        favorite: true,
      }).expect(422);
    });
  });

  describe('список', () => {
    it('отдаёт только доски воркспейса и скрывает soft-deleted', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const otherWorkspace = await createWorkspace(user.id);
      const active = await createBoard(workspace.id, user.id, 'Активная');
      const deleted = await createBoard(workspace.id, user.id, 'Удалённая');
      const foreign = await createBoard(otherWorkspace.id, user.id, 'Чужая');

      await prisma.board.update({
        where: { id: deleted.id },
        data: { deletedAt: new Date() },
      });

      const list = await listBoards(user.authorization, workspace.id).expect(
        200,
      );

      expect(list.body.items.map((item: { id: string }) => item.id)).toEqual([
        active.id,
      ]);
      expect(
        list.body.items.map((item: { id: string }) => item.id),
      ).not.toContain(foreign.id);
    });

    it('считает myRole как максимум источников (Р-14)', async () => {
      const owner = await createUser('Owner');
      const boardEditor = await createUser('Board editor');
      const linkEditor = await createUser('Link editor');
      const plainViewer = await createUser('Plain viewer');
      const workspace = await createWorkspace(owner.id, [
        { userId: boardEditor.id, role: 'viewer' },
        { userId: linkEditor.id, role: 'viewer' },
        { userId: plainViewer.id, role: 'viewer' },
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
        data: { linkId: link.id, userId: linkEditor.id, boardId: board.id },
      });

      const roleOf = async (authorization: string) => {
        const list = await listBoards(authorization, workspace.id).expect(200);
        return list.body.items[0].myRole;
      };

      await expect(roleOf(owner.authorization)).resolves.toBe('owner');
      await expect(roleOf(boardEditor.authorization)).resolves.toBe('editor');
      await expect(roleOf(linkEditor.authorization)).resolves.toBe('editor');
      await expect(roleOf(plainViewer.authorization)).resolves.toBe('viewer');
    });

    it('сортирует по updatedAt по убыванию, при равенстве — по id по убыванию', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const older = await createBoard(workspace.id, user.id, 'Старая');
      const newer = await createBoard(workspace.id, user.id, 'Новая');

      await prisma.board.update({
        where: { id: older.id },
        data: { updatedAt: new Date('2020-01-01T00:00:00.000Z') },
      });
      await prisma.board.update({
        where: { id: newer.id },
        data: { updatedAt: new Date('2021-01-01T00:00:00.000Z') },
      });

      let list = await listBoards(user.authorization, workspace.id).expect(200);
      expect(list.body.items.map((item: { id: string }) => item.id)).toEqual([
        newer.id,
        older.id,
      ]);

      await prisma.board.updateMany({
        where: { id: { in: [older.id, newer.id] } },
        data: { updatedAt: new Date('2022-01-01T00:00:00.000Z') },
      });

      list = await listBoards(user.authorization, workspace.id).expect(200);
      expect(list.body.items.map((item: { id: string }) => item.id)).toEqual(
        [older.id, newer.id].sort().reverse(),
      );
    });

    it('курсорная пагинация не дублирует и не теряет доски на стыке страниц', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const boards = [];

      for (let index = 0; index < 5; index += 1) {
        const board = await createBoard(
          workspace.id,
          user.id,
          `Доска ${index}`,
        );
        await prisma.board.update({
          where: { id: board.id },
          data: {
            updatedAt: new Date(`2026-01-0${index + 1}T00:00:00.000Z`),
          },
        });
        boards.push(board);
      }

      const expected = [...boards].reverse().map((board) => board.id);
      const seen: string[] = [];
      let cursor: string | null = null;

      for (let page = 0; page < 3; page += 1) {
        const query: string =
          cursor === null
            ? '?limit=2'
            : `?limit=2&cursor=${encodeURIComponent(cursor)}`;
        const response = await listBoards(
          user.authorization,
          workspace.id,
          query,
        ).expect(200);

        seen.push(
          ...response.body.items.map((item: { id: string }) => item.id),
        );
        cursor = response.body.nextCursor;
      }

      expect(seen).toEqual(expected);
      expect(new Set(seen).size).toBe(seen.length);
      expect(cursor).toBeNull();
    });

    it('курсор проходит стык досок с одинаковым updatedAt', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);
      const boards = [];

      for (let index = 0; index < 3; index += 1) {
        boards.push(
          await createBoard(workspace.id, user.id, `Одна дата ${index}`),
        );
      }

      await prisma.board.updateMany({
        where: { id: { in: boards.map((board) => board.id) } },
        data: { updatedAt: new Date('2026-02-01T00:00:00.000Z') },
      });

      // При одинаковом updatedAt порядок задаёт id desc; вторая страница
      // должна продолжить его, а не начать список заново.
      const expected = boards
        .map((board) => board.id)
        .sort()
        .reverse();

      const first = await listBoards(
        user.authorization,
        workspace.id,
        '?limit=2',
      ).expect(200);
      expect(first.body.items.map((item: { id: string }) => item.id)).toEqual(
        expected.slice(0, 2),
      );
      expect(first.body.nextCursor).toEqual(expect.any(String));

      const second = await listBoards(
        user.authorization,
        workspace.id,
        `?limit=2&cursor=${encodeURIComponent(first.body.nextCursor)}`,
      ).expect(200);
      expect(second.body.items.map((item: { id: string }) => item.id)).toEqual(
        expected.slice(2),
      );
      expect(second.body.nextCursor).toBeNull();
    });

    it('возвращает 422 на битый курсор', async () => {
      const user = await createUser();
      const workspace = await createWorkspace(user.id);

      const response = await listBoards(
        user.authorization,
        workspace.id,
        '?cursor=not-a-cursor',
      ).expect(422);

      expect(response.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'cursor' }],
      });
    });

    it('не раскрывает чужой воркспейс', async () => {
      const owner = await createUser('Owner');
      const stranger = await createUser('Stranger');
      const workspace = await createWorkspace(owner.id);

      await listBoards(stranger.authorization, workspace.id).expect(404);
    });
  });
});
