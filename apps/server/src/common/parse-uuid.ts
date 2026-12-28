import { uuidSchema } from '@fanera/contracts';
import { validationException } from './validation-error.js';

/**
 * HTTP-обёртка над `uuidSchema`: приводит отказ к 422 VALIDATION_ERROR с именем
 * поля. Нужна для входов вне schema-декораторов (guard, заголовок) и мест,
 * где поле в ошибке задаётся вручную. В WebSocket не используется: там отказ —
 * `CollabConnectError` в `connect_error`, а не HTTP-исключение.
 */
export function parseUuidField(value: unknown, field: string): string {
  const parsed = uuidSchema.safeParse(value);

  if (!parsed.success) {
    throw validationException(parsed.error.issues, field);
  }

  return parsed.data;
}
