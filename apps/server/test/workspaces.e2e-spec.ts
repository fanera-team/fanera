import {
  workspaceMemberListSchema,
  workspaceMemberSchema,
  workspaceSchema,
} from '@fanera/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PermissionService } from '../src/access/permission.service.js';
import { ApiModule } from '../src/app/api.module.js';
import { AccessTokenService } from '../src/auth/tokens/access-token.service.js';
import { IdempotencyRepository } from '../src/common/idempotency/idempotency.repository.js';
import { IdempotencyService } from '../src/common/idempotency/idempotency.service.js';
import { configureApp } from '../src/configure-app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { UsersService } from '../src/users/users.service.js';
import { WorkspacesRepository } from '../src/workspaces/workspaces.repository.js';
import { WorkspacesService } from '../src/workspaces/workspaces.service.js';

// Настоящий Postgres: проверяем транзакцию, FK и конкурентную идемпотентность.
const redis = { ping: vi.fn<() => Promise<void>>() };
const EMAIL_DOMAIN = '@workspaces.e2e.test';

class FailingRepository extends WorkspacesRepository {
  override async create(
    tx: Prisma.TransactionClient,
    params: { name: string; ownerId: string },
  ): Promise<never> {
    await tx.workspace.create({
      data: { name: params.name, ownerId: params.ownerId },
    });
    throw new Error('boom');
  }
}

describe('Workspaces (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let service: WorkspacesService;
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
    service = app.get(WorkspacesService);
    accessTokens = app.get(AccessTokenService);
  });

  afterEach(async () => {
    // Порядок важен из-за FK: ключи → членства → воркспейсы → пользователи.
    await prisma.idempotencyKey.deleteMany({
      where: { user: { email: { endsWith: EMAIL_DOMAIN } } },
    });
    await prisma.workspaceMember.deleteMany({
      where: {
        OR: [
          { user: { email: { endsWith: EMAIL_DOMAIN } } },
          { workspace: { owner: { email: { endsWith: EMAIL_DOMAIN } } } },
        ],
      },
    });
    await prisma.workspace.deleteMany({
      where: { owner: { email: { endsWith: EMAIL_DOMAIN } } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: EMAIL_DOMAIN } },
    });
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

  it('создаёт воркспейс и членство owner в одной транзакции', async () => {
    const user = await createUser();

    const workspace = await service.create(user.id, { name: 'Команда' });

    expect(workspaceSchema.safeParse(workspace).success).toBe(true);
    expect(workspace).toMatchObject({
      name: 'Команда',
      myRole: 'owner',
    });

    const stored = await prisma.workspace.findUnique({
      where: { id: workspace.id },
      include: { members: true },
    });
    expect(stored?.ownerId).toBe(user.id);
    expect(stored?.members).toEqual([
      expect.objectContaining({ userId: user.id, role: 'owner' }),
    ]);
  });

  it('возвращает только воркспейсы, где пользователь участник', async () => {
    const a = await createUser('A');
    const b = await createUser('B');
    const c = await createUser('C');

    const aWorkspace = await service.create(a.id, { name: 'A' });
    const bWorkspace = await service.create(b.id, { name: 'B' });

    expect((await service.list(a.id)).items.map((item) => item.id)).toEqual([
      aWorkspace.id,
    ]);
    expect((await service.list(b.id)).items.map((item) => item.id)).toEqual([
      bWorkspace.id,
    ]);
    expect(await service.list(c.id)).toEqual({ items: [] });
  });

  it('берёт myRole из членства пользователя', async () => {
    const owner = await createUser('Owner');
    const viewer = await createUser('Viewer');
    const workspace = await service.create(owner.id, { name: 'Shared' });

    await prisma.workspaceMember.create({
      data: { workspaceId: workspace.id, userId: viewer.id, role: 'viewer' },
    });

    const list = await service.list(viewer.id);

    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({
      id: workspace.id,
      myRole: 'viewer',
    });
  });

  it('сортирует список по createdAt по убыванию', async () => {
    const user = await createUser();
    const older = await service.create(user.id, { name: 'Старый' });
    const newer = await service.create(user.id, { name: 'Новый' });

    await prisma.workspace.update({
      where: { id: older.id },
      data: { createdAt: new Date('2020-01-01T00:00:00.000Z') },
    });

    const list = await service.list(user.id);

    expect(list.items.map((item) => item.id)).toEqual([newer.id, older.id]);
  });

  it('при равном createdAt сортирует по id по убыванию', async () => {
    const user = await createUser();
    const first = await service.create(user.id, { name: 'Первый' });
    const second = await service.create(user.id, { name: 'Второй' });

    await prisma.workspace.updateMany({
      where: { id: { in: [first.id, second.id] } },
      data: { createdAt: new Date('2021-01-01T00:00:00.000Z') },
    });

    const list = await service.list(user.id);
    const expected = [first.id, second.id].sort().reverse();

    expect(list.items.map((item) => item.id)).toEqual(expected);
  });

  it('не показывает soft-deleted воркспейс', async () => {
    const user = await createUser();
    const workspace = await service.create(user.id, { name: 'Удалённый' });

    await prisma.workspace.update({
      where: { id: workspace.id },
      data: { deletedAt: new Date() },
    });

    expect(await service.list(user.id)).toEqual({ items: [] });
  });

  it('не даёт создать два членства одной пары', async () => {
    const user = await createUser();
    const workspace = await service.create(user.id, { name: 'Команда' });

    await expect(
      prisma.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: 'viewer',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('откатывает транзакцию при ошибке и разрешает повтор с тем же ключом', async () => {
    const user = await createUser();
    const key = randomUUID();
    const failing = new WorkspacesService(
      new FailingRepository(prisma),
      new IdempotencyService(prisma, new IdempotencyRepository()),
      // create() не спрашивает права и не ищет пользователя — передаём заглушки.
      { getWorkspaceRole: async () => 'owner' } as unknown as PermissionService,
      { findById: async () => null } as unknown as UsersService,
    );

    await expect(
      failing.create(user.id, { name: 'Broken' }, key),
    ).rejects.toThrow('boom');

    expect(await prisma.workspace.count({ where: { ownerId: user.id } })).toBe(
      0,
    );
    expect(
      await prisma.workspaceMember.count({ where: { userId: user.id } }),
    ).toBe(0);
    expect(
      await prisma.idempotencyKey.count({ where: { userId: user.id } }),
    ).toBe(0);

    // Ключ откатился вместе с транзакцией: повтор не видит «занятый» ключ
    // и создаёт воркспейс заново.
    const created = await service.create(user.id, { name: 'Broken' }, key);

    expect(await prisma.workspace.count({ where: { ownerId: user.id } })).toBe(
      1,
    );
    expect(
      await prisma.workspaceMember.count({ where: { userId: user.id } }),
    ).toBe(1);

    // Следующий повтор того же запроса возвращает сохранённый ответ.
    const replay = await service.create(user.id, { name: 'Broken' }, key);

    expect(replay).toEqual(created);
    expect(await prisma.workspace.count({ where: { ownerId: user.id } })).toBe(
      1,
    );
    expect(
      await prisma.idempotencyKey.count({ where: { userId: user.id } }),
    ).toBe(1);
  });

  it('без ключа создаёт два разных воркспейса', async () => {
    const user = await createUser();

    const first = await service.create(user.id, { name: 'Первый' });
    const second = await service.create(user.id, { name: 'Второй' });

    expect(second.id).not.toBe(first.id);
    expect(await prisma.workspace.count({ where: { ownerId: user.id } })).toBe(
      2,
    );
  });

  describe('Участники воркспейса (HTTP)', () => {
    function getMembers(authorization: string, workspaceId: string) {
      return request(app.getHttpServer())
        .get(`/api/workspaces/${workspaceId}/members`)
        .set('Authorization', authorization);
    }

    it('возвращает участников с ролью и публичными данными пользователя', async () => {
      const owner = await createUser('Owner');
      const viewer = await createUser('Viewer');
      const workspace = await service.create(owner.id, { name: 'Команда' });

      await prisma.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: viewer.id,
          role: 'viewer',
        },
      });

      const response = await getMembers(
        owner.authorization,
        workspace.id,
      ).expect(200);

      // Ответ обязан совпадать с контрактом: схема из @fanera/contracts —
      // единственный источник правды для фронта и бэка.
      expect(workspaceMemberListSchema.safeParse(response.body).success).toBe(
        true,
      );
      expect(response.body.items).toHaveLength(2);
      // Точное сравнение ловит лишние поля: например, email или passwordHash
      // из строки БД не должны попасть в публичный ответ.
      expect(response.body.items).toEqual(
        expect.arrayContaining([
          {
            user: { id: owner.id, name: 'Owner', avatarUrl: null },
            role: 'owner',
            source: 'workspace',
          },
          {
            user: { id: viewer.id, name: 'Viewer', avatarUrl: null },
            role: 'viewer',
            source: 'workspace',
          },
        ]),
      );
    });

    it('участник с ролью viewer тоже видит список', async () => {
      const owner = await createUser('Owner');
      const viewer = await createUser('Viewer');
      const workspace = await service.create(owner.id, { name: 'Команда' });

      await prisma.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: viewer.id,
          role: 'viewer',
        },
      });

      const response = await getMembers(
        viewer.authorization,
        workspace.id,
      ).expect(200);

      expect(response.body.items).toHaveLength(2);
    });

    it('сортирует по joinedAt по убыванию, затем по userId по убыванию', async () => {
      const owner = await createUser('Owner');
      const first = await createUser('First');
      const second = await createUser('Second');
      const workspace = await service.create(owner.id, { name: 'Команда' });

      // Одинаковое время вступления проверяет второй ключ сортировки:
      // без него порядок между участниками будет случайным и тест «замигает».
      await prisma.workspaceMember.createMany({
        data: [
          {
            workspaceId: workspace.id,
            userId: first.id,
            role: 'viewer',
            joinedAt: new Date('2020-01-01T00:00:00.000Z'),
          },
          {
            workspaceId: workspace.id,
            userId: second.id,
            role: 'editor',
            joinedAt: new Date('2020-01-01T00:00:00.000Z'),
          },
        ],
      });

      const response = await getMembers(
        owner.authorization,
        workspace.id,
      ).expect(200);

      const list = workspaceMemberListSchema.parse(response.body);
      const expected = [owner.id, ...[first.id, second.id].sort().reverse()];

      expect(list.items.map((item) => item.user.id)).toEqual(expected);
    });

    it('не раскрывает участников чужого воркспейса', async () => {
      const owner = await createUser('Owner');
      const stranger = await createUser('Stranger');
      const workspace = await service.create(owner.id, { name: 'Команда' });

      // Не участник не должен узнать даже, существует ли воркспейс: 404, не 403.
      await getMembers(stranger.authorization, workspace.id).expect(404);
    });

    it('не отдаёт участников воркспейса из корзины', async () => {
      const owner = await createUser('Owner');
      const workspace = await service.create(owner.id, { name: 'Удалённый' });

      await prisma.workspace.update({
        where: { id: workspace.id },
        data: { deletedAt: new Date() },
      });

      await getMembers(owner.authorization, workspace.id).expect(404);
    });

    it('закрывает список без токена', async () => {
      const workspaceId = randomUUID();

      await request(app.getHttpServer())
        .get(`/api/workspaces/${workspaceId}/members`)
        .expect(401);
    });

    it('отклоняет невалидный workspaceId до запроса в БД', async () => {
      const user = await createUser('User');

      const response = await request(app.getHttpServer())
        .get('/api/workspaces/not-a-uuid/members')
        .set('Authorization', user.authorization)
        .expect(422);

      expect(response.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'workspaceId' }],
      });
    });

    describe('Смена роли (PATCH)', () => {
      function patchMember(
        authorization: string,
        workspaceId: string,
        userId: string,
        body: object,
      ) {
        return request(app.getHttpServer())
          .patch(`/api/workspaces/${workspaceId}/members/${userId}`)
          .set('Authorization', authorization)
          .send(body);
      }

      async function addMember(
        workspaceId: string,
        userId: string,
        role: 'viewer' | 'editor' | 'owner',
      ) {
        return prisma.workspaceMember.create({
          data: { workspaceId, userId, role },
        });
      }

      it('owner меняет роль участника, и список это показывает', async () => {
        const owner = await createUser('Owner');
        const member = await createUser('Member');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        await addMember(workspace.id, member.id, 'viewer');

        const response = await patchMember(
          owner.authorization,
          workspace.id,
          member.id,
          { role: 'editor' },
        ).expect(200);

        // Тело ответа — ровно Member из контракта, без полей строки БД.
        expect(workspaceMemberSchema.parse(response.body)).toEqual({
          user: { id: member.id, name: 'Member', avatarUrl: null },
          role: 'editor',
          source: 'workspace',
        });

        const list = await getMembers(owner.authorization, workspace.id).expect(
          200,
        );
        const parsed = workspaceMemberListSchema.parse(list.body);
        expect(parsed.items).toContainEqual({
          user: { id: member.id, name: 'Member', avatarUrl: null },
          role: 'editor',
          source: 'workspace',
        });
      });

      it('editor не может менять роли, в том числе назначать owner', async () => {
        const owner = await createUser('Owner');
        const editor = await createUser('Editor');
        const victim = await createUser('Victim');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        await addMember(workspace.id, editor.id, 'editor');
        await addMember(workspace.id, victim.id, 'viewer');

        await patchMember(editor.authorization, workspace.id, victim.id, {
          role: 'owner',
        }).expect(403);

        // Даже на роль, которую editor «вроде бы может»: менять роли — только owner.
        await patchMember(editor.authorization, workspace.id, victim.id, {
          role: 'editor',
        }).expect(403);

        const unchanged = await prisma.workspaceMember.findUnique({
          where: {
            workspaceId_userId: {
              workspaceId: workspace.id,
              userId: victim.id,
            },
          },
        });
        expect(unchanged?.role).toBe('viewer');
      });

      it('не даёт понизить владельца воркспейса', async () => {
        const owner = await createUser('Owner');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        await patchMember(owner.authorization, workspace.id, owner.id, {
          role: 'editor',
        }).expect(409);

        const unchanged = await prisma.workspaceMember.findUnique({
          where: {
            workspaceId_userId: { workspaceId: workspace.id, userId: owner.id },
          },
        });
        // owner_id в workspaces и role в workspace_members не должны разъехаться.
        expect(unchanged?.role).toBe('owner');
      });

      it('не даёт изменить роль тому, кто не участник воркспейса', async () => {
        const owner = await createUser('Owner');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        await patchMember(owner.authorization, workspace.id, randomUUID(), {
          role: 'viewer',
        }).expect(404);
      });

      it('не раскрывает чужой воркспейс', async () => {
        const owner = await createUser('Owner');
        const stranger = await createUser('Stranger');
        const member = await createUser('Member');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        await addMember(workspace.id, member.id, 'viewer');

        await patchMember(stranger.authorization, workspace.id, member.id, {
          role: 'owner',
        }).expect(404);
      });

      it('отклоняет невалидный userId до запроса в БД', async () => {
        const owner = await createUser('Owner');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        const response = await request(app.getHttpServer())
          .patch(`/api/workspaces/${workspace.id}/members/not-a-uuid`)
          .set('Authorization', owner.authorization)
          .send({ role: 'viewer' })
          .expect(422);

        expect(response.body).toMatchObject({
          code: 'VALIDATION_ERROR',
          errors: [{ field: 'userId' }],
        });
      });

      it.each([
        { role: 'admin' },
        {},
        { role: 'editor', userId: randomUUID() },
      ])('отклоняет некорректное тело %#', async (body) => {
        const owner = await createUser('Owner');
        const member = await createUser('Member');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        await addMember(workspace.id, member.id, 'viewer');

        const response = await patchMember(
          owner.authorization,
          workspace.id,
          member.id,
          body,
        ).expect(422);

        expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
        expect(response.body.errors).not.toHaveLength(0);
      });

      it('закрывает смену роли без токена', async () => {
        await request(app.getHttpServer())
          .patch(`/api/workspaces/${randomUUID()}/members/${randomUUID()}`)
          .send({ role: 'editor' })
          .expect(401);
      });
    });

    describe('Добавление участника (POST)', () => {
      function postMember(
        authorization: string,
        workspaceId: string,
        body: object,
        idempotencyKey?: string,
      ) {
        const req = request(app.getHttpServer())
          .post(`/api/workspaces/${workspaceId}/members`)
          .set('Authorization', authorization);

        if (idempotencyKey) req.set('Idempotency-Key', idempotencyKey);

        return req.send(body);
      }

      async function addMember(
        workspaceId: string,
        userId: string,
        role: 'viewer' | 'editor' | 'owner',
      ) {
        return prisma.workspaceMember.create({
          data: { workspaceId, userId, role },
        });
      }

      it('editor добавляет участника с ролью viewer', async () => {
        const owner = await createUser('Owner');
        const editor = await createUser('Editor');
        const newcomer = await createUser('Newcomer');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        await addMember(workspace.id, editor.id, 'editor');

        const response = await postMember(editor.authorization, workspace.id, {
          userId: newcomer.id,
          role: 'viewer',
        }).expect(201);

        expect(workspaceMemberSchema.parse(response.body)).toEqual({
          user: { id: newcomer.id, name: 'Newcomer', avatarUrl: null },
          role: 'viewer',
          source: 'workspace',
        });

        const stored = await prisma.workspaceMember.findUnique({
          where: {
            workspaceId_userId: {
              workspaceId: workspace.id,
              userId: newcomer.id,
            },
          },
        });
        // invited_by фиксирует, кто именно добавил участника.
        expect(stored).toMatchObject({
          role: 'viewer',
          invitedBy: editor.id,
        });
      });

      it('editor не может добавить участника с ролью owner', async () => {
        const owner = await createUser('Owner');
        const editor = await createUser('Editor');
        const newcomer = await createUser('Newcomer');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        await addMember(workspace.id, editor.id, 'editor');

        await postMember(editor.authorization, workspace.id, {
          userId: newcomer.id,
          role: 'owner',
        }).expect(400);

        expect(
          await prisma.workspaceMember.findUnique({
            where: {
              workspaceId_userId: {
                workspaceId: workspace.id,
                userId: newcomer.id,
              },
            },
          }),
        ).toBeNull();
      });

      it('owner добавляет второго владельца', async () => {
        const owner = await createUser('Owner');
        const coOwner = await createUser('Co-owner');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        const response = await postMember(owner.authorization, workspace.id, {
          userId: coOwner.id,
          role: 'owner',
        }).expect(201);

        expect(workspaceMemberSchema.parse(response.body)).toMatchObject({
          user: { id: coOwner.id },
          role: 'owner',
        });
      });

      it('не даёт добавить участника дважды', async () => {
        const owner = await createUser('Owner');
        const newcomer = await createUser('Newcomer');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        await postMember(owner.authorization, workspace.id, {
          userId: newcomer.id,
          role: 'viewer',
        }).expect(201);
        await postMember(owner.authorization, workspace.id, {
          userId: newcomer.id,
          role: 'editor',
        }).expect(409);

        expect(
          await prisma.workspaceMember.count({
            where: { workspaceId: workspace.id, userId: newcomer.id },
          }),
        ).toBe(1);
      });

      it('возвращает 409 при параллельном добавлении одного участника', async () => {
        const owner = await createUser('Owner');
        const newcomer = await createUser('Newcomer');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        const body = { userId: newcomer.id, role: 'viewer' };

        const responses = await Promise.all([
          postMember(owner.authorization, workspace.id, body, randomUUID()),
          postMember(owner.authorization, workspace.id, body, randomUUID()),
        ]);

        expect(
          responses.map(({ status }) => status).sort((a, b) => a - b),
        ).toEqual([201, 409]);
        expect(
          await prisma.workspaceMember.count({
            where: { workspaceId: workspace.id, userId: newcomer.id },
          }),
        ).toBe(1);
      });

      it('возвращает 404, если пользователя с таким id нет', async () => {
        const owner = await createUser('Owner');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        await postMember(owner.authorization, workspace.id, {
          userId: randomUUID(),
          role: 'viewer',
        }).expect(404);
      });

      it('не раскрывает чужой воркспейс', async () => {
        const owner = await createUser('Owner');
        const stranger = await createUser('Stranger');
        const newcomer = await createUser('Newcomer');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        await postMember(stranger.authorization, workspace.id, {
          userId: newcomer.id,
          role: 'viewer',
        }).expect(404);
      });

      it('viewer не может добавлять участников', async () => {
        const owner = await createUser('Owner');
        const viewer = await createUser('Viewer');
        const newcomer = await createUser('Newcomer');
        const workspace = await service.create(owner.id, { name: 'Команда' });
        await addMember(workspace.id, viewer.id, 'viewer');

        await postMember(viewer.authorization, workspace.id, {
          userId: newcomer.id,
          role: 'viewer',
        }).expect(403);
      });

      it.each([
        { userId: randomUUID(), role: 'admin' },
        { role: 'viewer' },
        { userId: 'not-a-uuid', role: 'viewer' },
        { userId: randomUUID(), role: 'viewer', ownerId: randomUUID() },
      ])('отклоняет некорректное тело %#', async (body) => {
        const owner = await createUser('Owner');
        const workspace = await service.create(owner.id, { name: 'Команда' });

        const response = await postMember(
          owner.authorization,
          workspace.id,
          body,
        ).expect(422);

        expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
        expect(response.body.errors).not.toHaveLength(0);
      });

      it('закрывает добавление без токена', async () => {
        await request(app.getHttpServer())
          .post(`/api/workspaces/${randomUUID()}/members`)
          .send({ userId: randomUUID(), role: 'viewer' })
          .expect(401);
      });
    });
  });

  describe('HTTP', () => {
    function postWorkspace(authorization: string, body: object, key?: string) {
      const http = request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', authorization);

      if (key) http.set('Idempotency-Key', key);

      return http.send(body);
    }

    it('создаёт воркспейс и возвращает его в списке', async () => {
      const user = await createUser();

      const created = await postWorkspace(user.authorization, {
        name: '  Fanera  ',
      }).expect(201);

      expect(created.body).toMatchObject({
        name: 'Fanera',
        myRole: 'owner',
      });

      const list = await request(app.getHttpServer())
        .get('/api/workspaces')
        .set('Authorization', user.authorization)
        .expect(200);

      expect(list.body).toEqual({ items: [created.body] });
    });

    it('без сессии возвращает 401', async () => {
      await request(app.getHttpServer()).get('/api/workspaces').expect(401);
      await request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', 'Bearer invalid')
        .send({ name: 'Fanera' })
        .expect(401);
    });

    it('отклоняет невалидное тело запроса', async () => {
      const user = await createUser();

      const blank = await postWorkspace(user.authorization, {
        name: '   ',
      }).expect(422);
      expect(blank.body).toMatchObject({ code: 'VALIDATION_ERROR' });

      const extra = await postWorkspace(user.authorization, {
        name: 'Fanera',
        ownerId: randomUUID(),
      }).expect(422);
      expect(extra.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('отклоняет Idempotency-Key, который не является UUID', async () => {
      const user = await createUser();

      const response = await postWorkspace(
        user.authorization,
        { name: 'Fanera' },
        'not-a-uuid',
      ).expect(422);

      expect(response.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'Idempotency-Key' }],
      });
    });

    it('повтор с тем же ключом возвращает тот же ответ', async () => {
      const user = await createUser();
      const key = randomUUID();

      const first = await postWorkspace(
        user.authorization,
        { name: 'Fanera' },
        key,
      ).expect(201);
      const second = await postWorkspace(
        user.authorization,
        { name: 'Fanera' },
        key,
      ).expect(201);

      expect(second.body).toEqual(first.body);
      expect(
        await prisma.workspace.count({ where: { ownerId: user.id } }),
      ).toBe(1);
    });

    it('тот же ключ с другим телом возвращает 422', async () => {
      const user = await createUser();
      const key = randomUUID();

      await postWorkspace(user.authorization, { name: 'Первое' }, key).expect(
        201,
      );
      const response = await postWorkspace(
        user.authorization,
        { name: 'Второе' },
        key,
      ).expect(422);

      expect(response.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    });

    it('параллельные запросы с одним ключом создают один воркспейс', async () => {
      const user = await createUser();
      const key = randomUUID();

      const [first, second] = await Promise.all([
        postWorkspace(user.authorization, { name: 'Параллельно' }, key).expect(
          201,
        ),
        postWorkspace(user.authorization, { name: 'Параллельно' }, key).expect(
          201,
        ),
      ]);

      expect(second.body).toEqual(first.body);
      expect(
        await prisma.workspace.count({ where: { ownerId: user.id } }),
      ).toBe(1);
    });
  });
});
