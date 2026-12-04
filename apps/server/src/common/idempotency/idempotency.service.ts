import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { IdempotencyRepository } from './idempotency.repository.js';
import { requestHash } from './request-hash.js';

export type IdempotencyRequest = {
  method: string;
  path: string;
  body: unknown;
};

export type ResponseSchema<T> = {
  parse(value: unknown): T;
};

export type IdempotentOperation<T> = {
  /** Ключ идемпотентности уникален в рамках пользователя: PK — (user_id, key). */
  userId: string;
  key?: string;
  operation: string;
  request: IdempotencyRequest;
  status: number;
  responseSchema: ResponseSchema<T>;
};

/**
 * Идемпотентное выполнение создающей операции (Р-38).
 * Ключ, создание и ответ коммитятся в одной транзакции.
 */
@Injectable()
export class IdempotencyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyRepository,
  ) {}

  async run<T extends Prisma.InputJsonValue>(
    params: IdempotentOperation<T>,
    create: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const { userId, key, operation, request, status, responseSchema } = params;

    return this.prisma.$transaction(async (tx) => {
      if (!key) return create(tx);

      // Ключ резервируется первым действием транзакции: параллельный повтор
      // ждёт её коммита и читает сохранённый ответ (Р-38).
      const hash = requestHash(request.method, request.path, request.body);
      const inserted = await this.idempotency.insert(tx, {
        userId,
        key,
        operation,
        requestHash: hash,
      });

      if (!inserted) {
        const saved = await this.idempotency.findUniqueOrThrow(tx, userId, key);

        if (!Buffer.from(saved.requestHash).equals(hash)) {
          throw new UnprocessableEntityException({
            code: 'IDEMPOTENCY_KEY_REUSED',
          });
        }

        return responseSchema.parse(saved.responseBody);
      }

      const result = await create(tx);

      await this.idempotency.saveResponse(tx, {
        userId,
        key,
        status,
        body: result,
      });

      return result;
    });
  }
}
