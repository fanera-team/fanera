import { workspaceSchema } from '@fanera/contracts';
import {
  UnprocessableEntityException,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { IdempotencyRepository } from '../src/common/idempotency/idempotency.repository.js';
import { IdempotencyService } from '../src/common/idempotency/idempotency.service.js';
import { configureApp } from '../src/configure-app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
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

  beforeAll(async () => {
    redis.ping.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    service = app.get(WorkspacesService);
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
    return prisma.user.create({
      data: { email: `${randomUUID()}${EMAIL_DOMAIN}`, name },
    });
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

  it('повтор с тем же ключом и телом возвращает тот же воркспейс', async () => {
    const user = await createUser();
    const key = randomUUID();

    const first = await service.create(user.id, { name: 'Команда' }, key);
    const second = await service.create(user.id, { name: 'Команда' }, key);

    expect(second).toEqual(first);
    expect(await prisma.workspace.count({ where: { ownerId: user.id } })).toBe(
      1,
    );
    expect(
      await prisma.idempotencyKey.count({ where: { userId: user.id } }),
    ).toBe(1);
  });

  it('тот же ключ с другим телом возвращает IDEMPOTENCY_KEY_REUSED', async () => {
    const user = await createUser();
    const key = randomUUID();
    await service.create(user.id, { name: 'Первое' }, key);

    const error = await service.create(user.id, { name: 'Второе' }, key).then(
      () => undefined,
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject(
      { code: 'IDEMPOTENCY_KEY_REUSED' },
    );
    expect(await prisma.workspace.count({ where: { ownerId: user.id } })).toBe(
      1,
    );
  });

  it('параллельные запросы с одним ключом создают один воркспейс', async () => {
    const user = await createUser();
    const key = randomUUID();

    const [first, second] = await Promise.all([
      service.create(user.id, { name: 'Параллельно' }, key),
      service.create(user.id, { name: 'Параллельно' }, key),
    ]);

    expect(second).toEqual(first);
    expect(await prisma.workspace.count({ where: { ownerId: user.id } })).toBe(
      1,
    );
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
});
