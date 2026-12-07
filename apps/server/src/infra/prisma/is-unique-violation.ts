import { Prisma } from '../../generated/prisma/client.js';

type UniqueConstraint = {
  modelName: string;
  fields: readonly string[];
  index: string;
};

/** Узнаёт только указанное уникальное ограничение, не все ошибки P2002. */
export function isUniqueViolation(
  error: unknown,
  expected: UniqueConstraint,
): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002' ||
    (error.meta?.modelName !== undefined &&
      error.meta.modelName !== expected.modelName)
  ) {
    return false;
  }

  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return (
      target.length === expected.fields.length &&
      target.every((field, index) => field === expected.fields[index])
    );
  }

  // Prisma 7 с @prisma/adapter-pg кладёт имя ограничения в ошибку адаптера.
  const adapterError = error.meta?.driverAdapterError;
  if (
    error.meta?.modelName !== expected.modelName ||
    typeof adapterError !== 'object' ||
    adapterError === null ||
    !('cause' in adapterError)
  ) {
    return false;
  }
  const cause = adapterError.cause;
  if (typeof cause !== 'object' || cause === null || !('constraint' in cause)) {
    return false;
  }
  const constraint = cause.constraint;
  return (
    typeof constraint === 'object' &&
    constraint !== null &&
    'index' in constraint &&
    constraint.index === expected.index
  );
}
