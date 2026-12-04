import type { FieldError } from '@fanera/contracts';
import { UnprocessableEntityException } from '@nestjs/common';

/** Сегмент пути поля: ключ или объект с ключом, как его отдают Standard Schema и Zod. */
type FieldPathSegment = PropertyKey | { readonly key: PropertyKey };

type FieldPath = readonly FieldPathSegment[];

type ValidationIssue = {
  message: string;
  path?: FieldPath;
};

/** 422 VALIDATION_ERROR в форме Problem: единый маппинг для пайпа и ручных проверок. */
export function validationException(
  issues: readonly ValidationIssue[],
  field?: string,
): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: 'VALIDATION_ERROR',
    errors: issues.map((issue): FieldError => ({
      field: field ?? fieldPath(issue.path),
      message: issue.message,
    })),
  });
}

function fieldPath(path: FieldPath | undefined): string {
  return (
    path
      ?.map((segment) =>
        String(typeof segment === 'object' ? segment.key : segment),
      )
      .join('.') ?? ''
  );
}
