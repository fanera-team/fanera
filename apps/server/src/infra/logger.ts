import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { currentRequestId } from './request-context.js';

/**
 * ConsoleLogger, который сам добавляет requestId текущего HTTP-запроса
 * в каждую запись. Вызывающему коду ничего передавать не нужно:
 * id берётся из requestContext (его заполняет requestIdMiddleware).
 * Вне запроса запись остаётся как есть.
 */
export class RequestAwareLogger extends ConsoleLogger {
  protected override printMessages(
    messages: unknown[],
    context?: string,
    logLevel?: LogLevel,
    writeStreamType?: 'stdout' | 'stderr',
    errorStack?: unknown,
    params?: Record<string, unknown>,
  ): void {
    const requestId = currentRequestId();
    // Явно переданный requestId важнее контекстного.
    const withRequestId =
      requestId === undefined ? params : { requestId, ...params };

    super.printMessages(
      messages,
      context,
      logLevel,
      writeStreamType,
      errorStack,
      withRequestId,
    );
  }
}

/**
 * В проде (NODE_ENV=production) — JSON для promtail → Loki, иначе —
 * обычный текст Nest. В JSON-режиме structuredParams + flattenParams кладут
 * объект после сообщения в корень записи, а не прячут под params.
 * redact маскирует секреты по именам полей, но строки и стек не редактирует:
 * тела запросов и токены в сообщения всё равно не кладём.
 */
export function createLogger(): ConsoleLogger {
  const redact = [
    'password',
    'passwordHash',
    'token',
    'accessToken',
    'refreshToken',
    'authorization',
    'cookie',
    'set-cookie',
    'secret',
    'apiKey',
  ];

  return process.env.NODE_ENV === 'production'
    ? new RequestAwareLogger({
        json: true,
        structuredParams: true,
        flattenParams: true,
        redact,
      })
    : new RequestAwareLogger({ redact });
}
