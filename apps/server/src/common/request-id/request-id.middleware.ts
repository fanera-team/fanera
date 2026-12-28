import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { requestContext } from '../../infra/request-context.js';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Чужой id принимаем, только если он безопасен для логов: без переносов строк
 * и пробелов, не длиннее 64 символов. Так id от nginx или фронта сквозной,
 * а подделать запись в логе через заголовок нельзя.
 */
const SAFE_REQUEST_ID = /^[\w.-]{1,64}$/;

export function resolveRequestId(incoming: string | undefined): string {
  return incoming !== undefined && SAFE_REQUEST_ID.test(incoming)
    ? incoming
    : randomUUID();
}

/**
 * Даёт каждому HTTP-запросу requestId: кладёт его в заголовок ответа
 * и в requestContext, откуда его берёт логгер.
 * Подключается первым, до body-parser и остальных middleware.
 */
export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const requestId = resolveRequestId(req.get(REQUEST_ID_HEADER));
  res.setHeader(REQUEST_ID_HEADER, requestId);
  requestContext.run({ requestId }, next);
}
