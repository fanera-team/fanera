import { parseUuidField } from '../parse-uuid.js';

const IDEMPOTENCY_KEY_FIELD = 'Idempotency-Key';

/** Отсутствие ключа допустимо; невалидный UUID — 422 с полем Idempotency-Key. */
export function parseIdempotencyKey(header: unknown): string | undefined {
  if (header === undefined) return undefined;

  return parseUuidField(header, IDEMPOTENCY_KEY_FIELD);
}
