import { UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { parseIdempotencyKey } from './idempotency-key.js';

describe('parseIdempotencyKey', () => {
  it('возвращает undefined, если заголовка нет', () => {
    expect(parseIdempotencyKey(undefined)).toBeUndefined();
  });

  it('возвращает UUID из заголовка', () => {
    const key = randomUUID();

    expect(parseIdempotencyKey(key)).toBe(key);
  });

  it.each(['not-a-uuid', '', 123])('отклоняет невалидный ключ %j', (value) => {
    const error = (() => {
      try {
        parseIdempotencyKey(value);
      } catch (reason) {
        return reason;
      }
      return undefined;
    })();

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject(
      {
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'Idempotency-Key' }],
      },
    );
  });
});
