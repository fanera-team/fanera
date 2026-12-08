import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ApiModule } from '../src/app/api.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { RefreshSessionRepository } from '../src/auth/sessions/refresh-session.repository.js';

const origin = 'http://localhost:5173';
const emailDomain = '@auth.e2e.test';
const password = 'test-password-123';
const redis = {
  ping: vi.fn(async () => undefined),
  incrementWindow: vi.fn(async () => ({ count: 1, retryAfterSeconds: 60 })),
};

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ApiModule] })
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    await prisma.refreshSession.deleteMany({
      where: { user: { email: { endsWith: emailDomain } } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: emailDomain } },
    });
  });

  afterAll(async () => app.close());

  it('регистрирует, входит, обновляет access без ротации и завершает текущую сессию', async () => {
    const email = `${randomUUID()}${emailDomain}`;
    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', origin)
      .send({ email, name: 'Alice', password })
      .expect(201);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.passwordHash).not.toContain(password);
    expect(register.body.user).toEqual({
      id: user.id,
      name: user.name,
      avatarUrl: null,
    });
    expect(JSON.stringify(register.body)).not.toContain(user.passwordHash);
    const registerCookie = String(register.headers['set-cookie']);
    expect(registerCookie).toContain('HttpOnly');
    expect(registerCookie).toContain('Secure');
    expect(registerCookie).toContain('SameSite=Lax');
    expect(registerCookie).toContain('Path=/api/auth');

    await request(app.getHttpServer()).get('/api/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/me')
      .set('Authorization', `Bearer ${register.body.accessToken}`)
      .expect(200, { id: user.id, email, name: user.name, avatarUrl: null });

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', origin)
      .send({ email: email.toUpperCase(), name: 'Other', password })
      .expect(409);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({ email, password: 'wrong-password' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({ email: `${randomUUID()}${emailDomain}`, password })
      .expect(401);

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({ email, password })
      .expect(200);
    expect(login.body.user.id).toBe(user.id);
    const loginCookie = String(login.headers['set-cookie']).split(';')[0];
    expect(loginCookie).toMatch(/^rt=[A-Za-z0-9_-]{43}$/);

    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', 'https://other.example')
      .set('Cookie', loginCookie)
      .expect(403);
    const refresh = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', loginCookie)
      .expect(200);
    expect(refresh.body.user.id).toBe(user.id);
    expect(refresh.body.accessToken).toBeTypeOf('string');
    expect(refresh.headers['set-cookie']).toBeUndefined();

    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', origin)
      .set('Cookie', loginCookie)
      .expect(204);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', loginCookie)
      .expect(401);

    // Logout отзывает только переданную сессию: регистрационная cookie ещё действует.
    const originalCookie = registerCookie.split(';')[0];
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', originalCookie)
      .expect(200);
  });

  it('откатывает создание пользователя при сбое выдачи refresh-сессии', async () => {
    const email = `${randomUUID()}${emailDomain}`;
    const sessions = app.get(RefreshSessionRepository);
    const create = vi
      .spyOn(sessions, 'create')
      .mockRejectedValueOnce(new Error('session storage failed'));
    try {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .set('Origin', origin)
        .send({ email, name: 'Alice', password })
        .expect(500);
      await expect(
        prisma.user.findUnique({ where: { email } }),
      ).resolves.toBeNull();
    } finally {
      create.mockRestore();
    }

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', origin)
      .send({ email, name: 'Alice', password })
      .expect(201);
    await expect(
      prisma.user.findUnique({ where: { email } }),
    ).resolves.not.toBeNull();
  });
});
