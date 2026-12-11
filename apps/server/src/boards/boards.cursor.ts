import { uuidSchema } from '@fanera/contracts';
import { z } from 'zod';
import { validationException } from '../common/validation-error.js';

/** Позиция в каталоге: сортировка идёт по `updatedAt desc, id desc`. */
export type BoardCursor = {
  updatedAt: Date;
  id: string;
};

// Формат из rest_api.yml: непрозрачный base64 от (sort_value, id).
const cursorPayloadSchema = z.tuple([z.iso.datetime(), uuidSchema]);

export function encodeCursor({ updatedAt, id }: BoardCursor): string {
  const payload = [updatedAt.toISOString(), id];

  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

/** Невалидный или подделанный курсор — 422 с полем cursor, а не 500. */
export function decodeCursor(value: string): BoardCursor {
  const parsed = cursorPayloadSchema.safeParse(decodeJson(value));

  if (!parsed.success) {
    throw validationException([{ message: 'Invalid cursor' }], 'cursor');
  }

  const [updatedAt, id] = parsed.data;

  return { updatedAt: new Date(updatedAt), id };
}

function decodeJson(value: string): unknown {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}
