import { UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { decodeCursor, encodeCursor } from './boards.cursor.js';

function encodePayload(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

describe('Board cursor', () => {
  const cursor = {
    updatedAt: new Date('2026-12-09T10:00:00.000Z'),
    id: randomUUID(),
  };

  it('восстанавливает позицию после round-trip', () => {
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('кодирует base64url без padding', () => {
    const encoded = encodeCursor(cursor);

    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(
      JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')),
    ).toEqual([cursor.updatedAt.toISOString(), cursor.id]);
  });

  it.each([
    ['не base64 и не JSON', 'not-a-cursor'],
    ['не кортеж', encodePayload({ updatedAt: cursor.updatedAt.toISOString() })],
    ['один элемент', encodePayload([cursor.updatedAt.toISOString()])],
    [
      'слишком много элементов',
      encodePayload([cursor.updatedAt.toISOString(), cursor.id, 'x']),
    ],
    ['не ISO-дата', encodePayload(['2026-12-09', cursor.id])],
    [
      'id не UUID',
      encodePayload([cursor.updatedAt.toISOString(), 'not-a-uuid']),
    ],
  ])('отклоняет курсор: %s', (_case, value) => {
    expect(() => decodeCursor(value)).toThrow(UnprocessableEntityException);
  });

  it('возвращает 422 с полем cursor', () => {
    expect.assertions(2);

    try {
      decodeCursor('not-a-cursor');
    } catch (error) {
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect(
        (error as UnprocessableEntityException).getResponse(),
      ).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'cursor' }],
      });
    }
  });
});
