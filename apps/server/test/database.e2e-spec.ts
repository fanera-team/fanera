import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ApiModule } from '../src/app/api.module.js';
import { configureApp } from '../src/configure-app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { isUniqueViolation } from '../src/infra/prisma/is-unique-violation.js';

// Настоящий Postgres: контейнер testcontainers, миграции — test/global-setup.ts.
// Redis подменяем: он к этой проверке не относится.
const redis = { ping: vi.fn<() => Promise<void>>() };
const EMAIL_DOMAIN = '@e2e.test';

describe('Database (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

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
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { email: { endsWith: EMAIL_DOMAIN } },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health видит настоящий Postgres', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.body).toMatchObject({ status: 'ok', postgres: 'up' });
  });

  it('сохраняет пользователя и читает его обратно', async () => {
    const email = `${randomUUID()}${EMAIL_DOMAIN}`;

    const created = await prisma.user.create({ data: { email, name: 'Test' } });
    const found = await prisma.user.findUnique({ where: { email } });

    expect(found).toEqual(created);
    expect(found?.createdAt).toBeInstanceOf(Date);
  });

  it('не даёт создать двух пользователей с одним email', async () => {
    const email = `${randomUUID()}${EMAIL_DOMAIN}`;
    await prisma.user.create({ data: { email, name: 'First' } });

    const duplicate: unknown = await prisma.user
      .create({ data: { email, name: 'Second' } })
      .catch((error: unknown) => error);

    // Проверяем реальную форму ошибки Prisma 7 + adapter-pg.
    expect(duplicate).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
    expect(duplicate).toMatchObject({ code: 'P2002' });
    expect(
      isUniqueViolation(duplicate, {
        modelName: Prisma.ModelName.User,
        constraintIndex: 'users_email_key',
      }),
    ).toBe(true);
  });

  it('сравнивает email без учёта регистра (citext)', async () => {
    const id = randomUUID();
    const email = `${id}${EMAIL_DOMAIN}`;
    const created = await prisma.user.create({
      data: { email: `${id.toUpperCase()}${EMAIL_DOMAIN}`, name: 'Upper' },
    });

    // Находим пользователя, даже если email набран в другом регистре
    const found = await prisma.user.findUnique({ where: { email } });
    expect(found?.id).toBe(created.id);

    // И не даём завести второй аккаунт на тот же ящик
    await expect(
      prisma.user.create({ data: { email, name: 'Lower' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('board_updates партиционирован по board_id на 16 частей с агрессивным autovacuum', async () => {
    const parent = await prisma.$queryRaw<
      Array<{ relkind: string; partstrat: string }>
    >`
      SELECT c.relkind::text AS relkind, pt.partstrat::text AS partstrat
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_partitioned_table pt ON pt.partrelid = c.oid
      WHERE n.nspname = 'collab' AND c.relname = 'board_updates'
    `;

    expect(parent).toEqual([{ relkind: 'p', partstrat: 'h' }]);

    const partitions = await prisma.$queryRaw<
      Array<{
        name: string;
        vacuumScaleFactor: number;
        vacuumThreshold: number;
        analyzeScaleFactor: number;
        analyzeThreshold: number;
      }>
    >`
      SELECT child.relname::text AS name,
             (SELECT o.option_value::double precision
              FROM pg_options_to_table(child.reloptions) o
              WHERE o.option_name = 'autovacuum_vacuum_scale_factor') AS "vacuumScaleFactor",
             (SELECT o.option_value::integer
              FROM pg_options_to_table(child.reloptions) o
              WHERE o.option_name = 'autovacuum_vacuum_threshold') AS "vacuumThreshold",
             (SELECT o.option_value::double precision
              FROM pg_options_to_table(child.reloptions) o
              WHERE o.option_name = 'autovacuum_analyze_scale_factor') AS "analyzeScaleFactor",
             (SELECT o.option_value::integer
              FROM pg_options_to_table(child.reloptions) o
              WHERE o.option_name = 'autovacuum_analyze_threshold') AS "analyzeThreshold"
      FROM pg_inherits i
      JOIN pg_class child ON child.oid = i.inhrelid
      JOIN pg_class parent ON parent.oid = i.inhparent
      JOIN pg_namespace n ON n.oid = parent.relnamespace
      WHERE n.nspname = 'collab' AND parent.relname = 'board_updates'
      ORDER BY child.relname
    `;

    expect(partitions).toHaveLength(16);
    for (const partition of partitions) {
      expect(partition).toMatchObject({
        vacuumScaleFactor: 0,
        vacuumThreshold: 50,
        analyzeScaleFactor: 0,
        analyzeThreshold: 50,
      });
    }
  });
});
