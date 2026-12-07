import { uuidSchema } from '@fanera/contracts';
import { validationException } from '../validation-error.js';

const IDEMPOTENCY_KEY_FIELD = 'Idempotency-Key';
const idempotencyKeySchema = uuidSchema.optional();

/** Отсутствие ключа допустимо; невалидный UUID — 422 с полем Idempotency-Key. */
export function parseIdempotencyKey(header: unknown): string | undefined {
  const parsed = idempotencyKeySchema.safeParse(header);
  if (!parsed.success) {
    throw validationException(parsed.error.issues, IDEMPOTENCY_KEY_FIELD);
  }

  return parsed.data;
}
