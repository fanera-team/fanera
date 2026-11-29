import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';

type NewIdempotencyKey = {
  userId: string;
  key: string;
  operation: string;
  requestHash: Uint8Array<ArrayBuffer>;
};

type IdempotencyResponse = {
  userId: string;
  key: string;
  status: number;
  body: Prisma.InputJsonValue;
};

/**
 * Общая таблица ключей идемпотентности (core.idempotency_keys, Р-38).
 * Транзакцией владеет сервис: все методы работают в переданном tx.
 */
@Injectable()
export class IdempotencyRepository {
  async insert(
    tx: Prisma.TransactionClient,
    params: NewIdempotencyKey,
  ): Promise<boolean> {
    // ON CONFLICT DO NOTHING: параллельный запрос ждёт коммита первого,
    // после чего вставка не происходит. P2002 внутри tx ловить нельзя —
    // Postgres переводит транзакцию в aborted.
    const { count } = await tx.idempotencyKey.createMany({
      data: [params],
      skipDuplicates: true,
    });

    return count === 1;
  }

  findUniqueOrThrow(tx: Prisma.TransactionClient, userId: string, key: string) {
    return tx.idempotencyKey.findUniqueOrThrow({
      where: { userId_key: { userId, key } },
    });
  }

  async saveResponse(
    tx: Prisma.TransactionClient,
    response: IdempotencyResponse,
  ): Promise<void> {
    const { userId, key, status, body } = response;

    await tx.idempotencyKey.update({
      where: { userId_key: { userId, key } },
      data: { responseStatus: status, responseBody: body },
    });
  }
}
