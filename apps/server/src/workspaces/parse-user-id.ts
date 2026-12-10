import { uuidSchema } from '@fanera/contracts';
import { validationException } from '../common/validation-error.js';

export function parseUserId(value: unknown): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw validationException(parsed.error.issues, 'userId');
  }

  return parsed.data.toLowerCase();
}
