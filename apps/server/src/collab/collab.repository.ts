import { Injectable } from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';

// Prisma Bytes требует Uint8Array<ArrayBuffer>, а Yjs возвращает
// Uint8Array<ArrayBufferLike>. На границе с БД копируем байты в ArrayBuffer.
function toDbBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(bytes);
}

@Injectable()
export class CollabRepository {
  constructor(private readonly prisma: PrismaService) {}

  // загрузка всего, что нужно для сборки yjs документа: снапшот доски и оставшиеся правки
  async loadDocument(boardId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        // достаём снапшот доски
        const document = await tx.boardDocument.findUnique({
          where: { boardId },
        });

        // все правки, ещё не влитые в снапшот
        const updates = await tx.boardUpdate.findMany({
          where: { boardId },
        });

        return { document, updates };
      },
      // Транзакция на этом уровне изоляции видит стабильное, «замороженное» представление базы данных (снапшот)
      // на первом запросе. Она видит все коммиты до снимка и не видит коммитов после него, которые были сделаны
      // другими транзакциями параллельно с ней

      // для того, чтобы компакция не могла закоммититься между запросами в транзакции,
      // иначе можно прочитать старый снапшот и уже пустой лог
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  // сохранить/обновить снапшот (полное состояние документа на момент времени)
  async saveDocument(
    tx: Prisma.TransactionClient,
    boardId: string,
    state: Uint8Array,
    stateVector: Uint8Array,
  ) {
    const dbState = toDbBytes(state);
    const dbStateVector = toDbBytes(stateVector);

    return tx.boardDocument.upsert({
      where: { boardId },
      create: { boardId, state: dbState, stateVector: dbStateVector },
      update: { state: dbState, stateVector: dbStateVector },
    });
  }

  // добавить пачку правок в журнал; позже компакция вольёт её в снапшот
  async insertUpdates(
    boardId: string,
    update: Uint8Array,
    instanceId: string,
    updateHash: Uint8Array,
  ): Promise<boolean> {
    const { count } = await this.prisma.boardUpdate.createMany({
      data: {
        boardId,
        instanceId,
        update: toDbBytes(update),
        updateHash: toDbBytes(updateHash),
      },
      skipDuplicates: true,
    });

    return count > 0;
  }

  // удалить ровно те строки журнала, которые влиты в новый снапшот
  async deleteCompacted(
    tx: Prisma.TransactionClient,
    boardId: string,
    seq: bigint[],
  ) {
    return tx.boardUpdate.deleteMany({
      where: { boardId, seq: { in: seq } },
    });
  }
}
