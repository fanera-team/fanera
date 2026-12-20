import { meSchema } from '@fanera/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ApiModule } from '../src/app/api.module.js';
import { AccessTokenService } from '../src/auth/tokens/access-token.service.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';

// Настоящий Postgres: проверяем, что в базе меняется ровно то, что разрешено.
const redis = { ping: vi.fn<() => Promise<void>>() };
const EMAIL_DOMAIN = '@me.e2e.test';

describe('PATCH /me (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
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
    accessTokens = app.get(AccessTokenService);
  });

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { email: { endsWith: EMAIL_DOMAIN } },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  async function createUser(name = 'Старое имя') {
    const user = await prisma.user.create({
      data: { email: `${randomUUID()}${EMAIL_DOMAIN}`, name },
    });
    const authorization = `Bearer ${await accessTokens.issue(user.id)}`;
    return { ...user, authorization };
  }

  function patchMe(authorization: string | undefined, body: object) {
    const req = request(app.getHttpServer()).patch('/api/me');
    if (authorization) req.set('Authorization', authorization);
    return req.send(body);
  }

  it('меняет имя, обрезая пробелы, и возвращает профиль', async () => {
    const user = await createUser();

    const response = await patchMe(user.authorization, {
      name: '  Новое имя  ',
    }).expect(200);

    // meSchema.parse отбрасывает лишние ключи, поэтому утечку хэша проверяем на сыром ответе.
    expect(response.body).not.toHaveProperty('passwordHash');
    expect(meSchema.parse(response.body)).toEqual({
      id: user.id,
      email: user.email,
      name: 'Новое имя',
      avatarUrl: null,
    });
    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored?.name).toBe('Новое имя');
  });

  it('при пустом теле ничего не меняет и возвращает текущий профиль', async () => {
    const user = await createUser();

    const response = await patchMe(user.authorization, {}).expect(200);

    expect(response.body).toMatchObject({ id: user.id, name: 'Старое имя' });
    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored?.updatedAt).toEqual(user.updatedAt);
  });

  it('не даёт изменить чужие поля: 422 и база не меняется', async () => {
    const user = await createUser();

    // role у User нет (роль живёт у участника воркспейса), но попытка тоже должна отклоняться.
    for (const body of [
      { email: `other${EMAIL_DOMAIN}` },
      { name: 'Новое имя', id: randomUUID() },
      { name: 'Новое имя', role: 'owner' },
      { passwordHash: 'x' },
    ]) {
      const response = await patchMe(user.authorization, body).expect(422);
      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    }

    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored).toMatchObject({ email: user.email, name: 'Старое имя' });
  });

  it('отклоняет пустое и слишком длинное имя', async () => {
    const user = await createUser();

    await patchMe(user.authorization, { name: '   ' }).expect(422);
    await patchMe(user.authorization, { name: 'a'.repeat(101) }).expect(422);
  });

  it('меняет только свой профиль', async () => {
    const me = await createUser('Я');
    const other = await createUser('Другой');

    await patchMe(me.authorization, { name: 'Переименован' }).expect(200);

    const stored = await prisma.user.findUnique({ where: { id: other.id } });
    expect(stored?.name).toBe('Другой');
  });

  it('без токена возвращает 401', async () => {
    await patchMe(undefined, { name: 'Кто-то' }).expect(401);
  });

  it('если пользователя уже удалили, возвращает 401, а не 500', async () => {
    const user = await createUser();
    await prisma.user.delete({ where: { id: user.id } });

    await patchMe(user.authorization, { name: 'Призрак' }).expect(401);
  });
});
