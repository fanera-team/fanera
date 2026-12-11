import { uuidSchema } from '@fanera/contracts';
import { validationException } from '../common/validation-error.js';

export function parseUuidField(value: unknown, field: string): string {
  const parsed = uuidSchema.safeParse(value);

  if (!parsed.success) {
    throw validationException(parsed.error.issues, field);
  }

  return parsed.data.toLowerCase();
}
