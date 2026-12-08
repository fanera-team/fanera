import { Prisma } from '../../generated/prisma/client.js';

type AdapterMeta = {
  modelName?: unknown;
  driverAdapterError?: { cause?: { constraint?: { index?: unknown } } };
};

/** P2002 на конкретном уникальном индексе Prisma 7 + @prisma/adapter-pg. */
export function isUniqueViolation(
  error: unknown,
  expected: { modelName: string; constraintIndex: string },
): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }

  const meta = error.meta as AdapterMeta | undefined;
  return (
    meta?.modelName === expected.modelName &&
    meta.driverAdapterError?.cause?.constraint?.index ===
      expected.constraintIndex
  );
}
