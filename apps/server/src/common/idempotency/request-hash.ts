import { createHash } from 'node:crypto';

/**
 * Отпечаток запроса для Idempotency-Key: method, path и body.
 * Ключи объектов сортируются, чтобы порядок полей в JSON не влиял на хеш.
 */
export function requestHash(
  method: string,
  path: string,
  body: unknown,
): Uint8Array<ArrayBuffer> {
  const digest = createHash('sha256')
    .update(JSON.stringify({ method, path, body: canonicalize(body) }))
    .digest();

  return Uint8Array.from(digest);
}

/**
 * Приводит JSON-значение к виду, не зависящему от порядка ключей объектов
 * на любом уровне вложенности: `{ a: 1, b: 2 }` и `{ b: 2, a: 1 }` дают
 * одинаковый результат. Порядок элементов массива сохраняется — он значим.
 */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);

  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalize(value[key])]),
    );
  }

  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
