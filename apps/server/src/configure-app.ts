import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import type { Express } from 'express';
import type { Env } from './config/env.schema.js';
import { HttpProblemFilter } from './common/filters/http-problem.filter.js';
import { setupSwagger } from './common/openapi/setup-swagger.js';
import {
  REQUEST_ID_HEADER,
  requestIdMiddleware,
} from './common/request-id/request-id.middleware.js';
import { ProblemValidationPipe } from './common/pipes/problem-validation.pipe.js';

export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const express = app.getHttpAdapter().getInstance() as Express;
  express.set('trust proxy', config.get('TRUST_PROXY_HOPS', { infer: true }));

  // health и metrics живут вне /api: их дёргают docker healthcheck и Prometheus
  app.setGlobalPrefix('api', { exclude: ['health', 'metrics'] });

  // Первым: requestId нужен в логах всех следующих шагов, включая ошибки.
  app.use(requestIdMiddleware);

  // Безопасные HTTP-заголовки
  app.use(helmet());

  app.enableCors({
    // Массив, а не строка: со строкой cors отдаёт заголовок и чужим origin
    origin: [config.get('WEB_ORIGIN', { infer: true })],
    credentials: true,
    // Без этого браузерный JS не прочитает заголовок из ответа на другой origin.
    exposedHeaders: [REQUEST_ID_HEADER],
  });

  // Ошибки HTTP-запросов → Problem Details; подробности 5xx — только в логах.
  app.useGlobalFilters(new HttpProblemFilter());

  // Zod-схемы из @Body/@Param/@Query; ошибки валидации → 422 с путями полей.
  app.useGlobalPipes(new ProblemValidationPipe());

  // Контракт API: UI на /api/docs, JSON на /api/docs/openapi.json
  setupSwagger(app);
}
