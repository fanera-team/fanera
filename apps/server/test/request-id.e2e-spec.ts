import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Post,
  type INestApplication,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { setTimeout as sleep } from 'node:timers/promises';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { z } from 'zod';
import { Public } from '../src/common/decorators/public.decorator.js';
import { envSchema } from '../src/config/env.schema.js';
import { configureApp } from '../src/configure-app.js';
import { createLogger } from '../src/infra/logger.js';

const traceBodySchema = z.object({ label: z.string() });

// Контроллер существует только в тестовом приложении: пишет в лог после
// паузы, чтобы обработка параллельных запросов перемешалась.
@Public()
@Controller('trace')
class TraceController {
  private readonly logger = new Logger('TraceController');

  @Get(':label/:delayMs')
  async get(@Param('label') label: string, @Param('delayMs') delayMs: string) {
    await sleep(Number(delayMs));
    this.logger.log('handled', { label });
    return { label };
  }

  @Post()
  async post(@Body({ schema: traceBodySchema }) body: { label: string }) {
    await sleep(5);
    this.logger.log('handled', { label: body.label });
    return body;
  }
}

type LogRecord = Record<string, unknown>;

describe('requestId (e2e)', () => {
  let app: INestApplication<App>;
  let output: string[];

  beforeEach(async () => {
    // JSON-логгер, как в проде: так записи можно разобрать и проверить.
    vi.stubEnv('NODE_ENV', 'production');
    output = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
      ],
      controllers: [TraceController],
    }).compile();
    app = moduleRef.createNestApplication({ logger: createLogger() });
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  function handledRecords(): LogRecord[] {
    return output
      .flatMap((line) => line.split('\n'))
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as LogRecord)
      .filter((record) => record.message === 'handled');
  }

  function recordFor(label: string): LogRecord | undefined {
    return handledRecords().find((record) => record.label === label);
  }

  it('у параллельных запросов разные requestId, и каждый в логе своего запроса', async () => {
    // Первый запрос отвечает позже второго: проверяем, что контексты не путаются.
    const [slow, fast] = await Promise.all([
      request(app.getHttpServer()).get('/api/trace/slow/40').expect(200),
      request(app.getHttpServer()).get('/api/trace/fast/5').expect(200),
    ]);

    const slowId = slow.get('X-Request-Id');
    const fastId = fast.get('X-Request-Id');
    expect(slowId).toBeTruthy();
    expect(fastId).toBeTruthy();
    expect(slowId).not.toBe(fastId);
    expect(recordFor('slow')?.requestId).toBe(slowId);
    expect(recordFor('fast')?.requestId).toBe(fastId);
  });

  it('сохраняет requestId после разбора JSON-тела', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/trace')
      .send({ label: 'with-body' })
      .expect(201);

    expect(recordFor('with-body')?.requestId).toBe(res.get('X-Request-Id'));
  });

  it('берёт безопасный X-Request-Id из запроса', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/trace/forwarded/0')
      .set('X-Request-Id', 'nginx-42')
      .expect(200);

    expect(res.get('X-Request-Id')).toBe('nginx-42');
    expect(recordFor('forwarded')?.requestId).toBe('nginx-42');
  });

  it('отдаёт requestId и в ответе с ошибкой', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/no-such-route')
      .expect(404);

    expect(res.get('X-Request-Id')).toBeTruthy();
  });

  it('разрешает браузеру читать X-Request-Id через CORS', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/trace/cors/0')
      .set('Origin', 'http://localhost:5173')
      .expect(200);

    expect(res.get('Access-Control-Expose-Headers')).toContain('X-Request-Id');
  });
});
