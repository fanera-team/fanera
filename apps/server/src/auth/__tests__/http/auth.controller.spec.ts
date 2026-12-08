import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../../../configure-app.js';
import { RedisThrottlerStorage } from '../../../infra/redis/throttler-storage.js';
import { AuthController } from '../../http/auth.controller.js';
import { AuthService } from '../../auth.service.js';
import { OriginGuard } from '../../http/origin.guard.js';

describe('AuthController HTTP', () => {
  const origin = 'http://localhost:5173';
  const apiOrigin = 'http://localhost:3001';
  const authResponse = {
    accessToken: 'signed-access-token',
    expiresIn: 900,
    user: {
      id: '019ac6a0-75bd-7653-beda-6fb26985a970',
      name: 'Alice',
      avatarUrl: null,
    },
  };
  const auth = {
    register: vi.fn(),
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
  };
  const redis = { incrementWindow: vi.fn() };
  let attempts = 0;
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ limit: 5, ttl: 60_000 }],
          ipv6SubnetPrefix: 128,
          storage: new RedisThrottlerStorage(redis),
        }),
      ],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: auth },
        {
          provide: ConfigService,
          useValue: {
            get: (name: string) => {
              if (name === 'TRUST_PROXY_HOPS') return 1;
              return name === 'API_ORIGIN' ? apiOrigin : origin;
            },
          },
        },
        ThrottlerGuard,
        OriginGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => app.close());
  beforeEach(() => {
    vi.resetAllMocks();
    attempts = 0;
    redis.incrementWindow.mockImplementation(async () => ({
      count: ++attempts,
      retryAfterSeconds: 45,
    }));
  });

  it('регистрация возвращает access в JSON и refresh только в защищённой cookie', async () => {
    auth.register.mockResolvedValue({
      body: authResponse,
      refreshToken: 'random-refresh-token',
    });

    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', origin)
      .send({
        email: 'alice@fanera.local',
        name: 'Alice',
        password: 'password123',
      })
      .expect(201);

    expect(response.body).toEqual(authResponse);
    expect(String(response.headers['set-cookie'])).toContain(
      'rt=random-refresh-token',
    );
    expect(String(response.headers['set-cookie'])).toContain('HttpOnly');
    expect(String(response.headers['set-cookie'])).toContain('Secure');
    expect(String(response.headers['set-cookie'])).toContain('SameSite=Lax');
    expect(String(response.headers['set-cookie'])).toContain('Path=/api/auth');
    expect(JSON.stringify(response.body)).not.toContain('random-refresh-token');
  });

  it('вход отдаёт общий 401 без указания, существует ли email', async () => {
    auth.login.mockRejectedValue(new UnauthorizedException());

    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({ email: 'alice@fanera.local', password: 'wrong' })
      .expect(401);

    expect(JSON.stringify(response.body)).not.toContain('alice@fanera.local');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('отклоняет некорректные данные регистрации до создания пользователя', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', origin)
      .send({ email: 'invalid', name: '', password: 'short' })
      .expect(422);

    expect(auth.register).not.toHaveBeenCalled();
  });

  it('не создаёт пользователя при регистрации без Origin или с чужого Origin', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'alice@fanera.local',
        name: 'Alice',
        password: 'password123',
      })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', 'https://other.example')
      .send({
        email: 'alice@fanera.local',
        name: 'Alice',
        password: 'password123',
      })
      .expect(403);
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('разрешает регистрацию из Swagger UI на настроенном API origin', async () => {
    auth.register.mockResolvedValue({
      body: authResponse,
      refreshToken: 'random-refresh-token',
    });

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', apiOrigin)
      .send({
        email: 'alice@fanera.local',
        name: 'Alice',
        password: 'password123',
      })
      .expect(201);

    expect(auth.register).toHaveBeenCalledOnce();
  });

  it('не принимает подменённый Host и proxy-заголовки вместо разрешённого Origin', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('Origin', 'https://other.example')
      .set('Host', 'other.example')
      .set('X-Forwarded-Host', 'other.example')
      .set('X-Forwarded-Proto', 'https')
      .send({
        email: 'alice@fanera.local',
        name: 'Alice',
        password: 'password123',
      })
      .expect(403);

    expect(auth.register).not.toHaveBeenCalled();
  });

  it('шестую попытку входа с одного IP отклоняет с Retry-After', async () => {
    auth.login.mockResolvedValue({
      body: authResponse,
      refreshToken: 'random-refresh-token',
    });
    for (let attempt = 0; attempt < 5; attempt++) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', origin)
        .send({ email: 'alice@fanera.local', password: 'password123' })
        .expect(200);
    }
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({ email: 'alice@fanera.local', password: 'password123' })
      .expect(429);

    expect(response.headers['retry-after']).toBe('45');
    expect(response.body).toMatchObject({
      status: 429,
      code: 'TOO_MANY_REQUESTS',
    });
    expect(response.body).not.toHaveProperty('detail');
    expect(auth.login).toHaveBeenCalledTimes(5);
    expect(redis.incrementWindow).toHaveBeenCalledTimes(6);
  });

  it('не устанавливает сессию при входе с чужого Origin', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'https://other.example')
      .send({ email: 'alice@fanera.local', password: 'password123' })
      .expect(403);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('пропускает вход при отказе Redis', async () => {
    redis.incrementWindow.mockRejectedValueOnce(new Error('redis unavailable'));
    auth.login.mockResolvedValue({
      body: authResponse,
      refreshToken: 'random-refresh-token',
    });
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({ email: 'alice@fanera.local', password: 'password123' })
      .expect(200);
    expect(auth.login).toHaveBeenCalledOnce();
  });

  it('разделяет лимит по адресам клиентов за одним proxy', async () => {
    auth.login.mockResolvedValue({
      body: authResponse,
      refreshToken: 'random-refresh-token',
    });
    for (const address of ['192.0.2.1', '192.0.2.2']) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', address)
        .send({ email: 'alice@fanera.local', password: 'password123' })
        .expect(200);
    }
    const first = redis.incrementWindow.mock.calls[0]?.[0];
    const second = redis.incrementWindow.mock.calls[1]?.[0];
    expect(first).not.toBe(second);
  });

  it('не объединяет разные IPv6-адреса одной сети в один лимит', async () => {
    const counts = new Map<string, number>();
    redis.incrementWindow.mockImplementation(async (key: string) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { count, retryAfterSeconds: 45 };
    });
    auth.login.mockResolvedValue({
      body: authResponse,
      refreshToken: 'random-refresh-token',
    });

    const loginFrom = (address: string) =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', address)
        .send({ email: 'alice@fanera.local', password: 'password123' });

    for (let attempt = 0; attempt < 5; attempt++) {
      await loginFrom('2001:db8:1:2::1').expect(200);
    }
    await loginFrom('2001:db8:1:2::2').expect(200);
    await loginFrom('2001:db8:1:2::1').expect(429);

    expect(counts.size).toBe(2);
    expect(auth.login).toHaveBeenCalledTimes(6);
  });

  it('refresh требует допустимый Origin и cookie, выдаёт новый access без ротации', async () => {
    auth.refresh.mockResolvedValue(authResponse);

    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', 'rt=random-refresh-token')
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', 'https://other.example')
      .set('Cookie', 'rt=random-refresh-token')
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .expect(401);
    expect(auth.refresh).not.toHaveBeenCalled();
    const response = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', 'rt=random-refresh-token')
      .expect(200);

    expect(response.body).toEqual(authResponse);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(auth.refresh).toHaveBeenCalledOnce();
    expect(auth.refresh).toHaveBeenCalledWith('random-refresh-token');
  });

  it('выход отзывает сессию и удаляет cookie', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', origin)
      .set('Cookie', 'rt=random-refresh-token')
      .expect(204);

    expect(auth.logout).toHaveBeenCalledWith('random-refresh-token');
    expect(String(response.headers['set-cookie'])).toContain('rt=;');
    expect(String(response.headers['set-cookie'])).toContain('Path=/api/auth');
  });

  it('не отзывает cookie по запросу с чужого Origin', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', 'https://other.example')
      .set('Cookie', 'rt=random-refresh-token')
      .expect(403);

    expect(auth.logout).not.toHaveBeenCalled();
  });
});
