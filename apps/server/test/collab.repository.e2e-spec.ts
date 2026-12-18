import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { createHash, randomUUID } from 'node:crypto';
import * as Y from 'yjs';
import { CollabRepository } from '../src/collab/collab.repository.js';
import { CollabModule } from '../src/collab/collab.module.js';
import { envSchema } from '../src/config/env.schema.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';

// Настоящий Postgres: контейнер testcontainers, миграции — test/global-setup.ts.
// Redis и HTTP здесь не нужны: проверяем только запросы репозитория.
describe('CollabRepository (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: CollabRepository;
  const boardIds: string[] = [];

  function newBoardId(): string {
    const boardId = randomUUID();
    boardIds.push(boardId);
    return boardId;
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          validationSchema: envSchema,
        }),
        PrismaModule,
        CollabModule,
      ],
    }).compile();
    await moduleRef.init();

    prisma = moduleRef.get(PrismaService);
    repository = moduleRef.get(CollabRepository);
  });

  afterEach(async () => {
    const ids = boardIds.splice(0);

    if (ids.length === 0) return;

    await prisma.boardUpdate.deleteMany({
      where: { boardId: { in: ids } },
    });
    await prisma.boardDocument.deleteMany({
      where: { boardId: { in: ids } },
    });
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('возвращает снапшот и все оставшиеся правки доски', async () => {
    const boardId = newBoardId();
    const state = bytes(1, 2, 3);
    const stateVector = bytes(4, 5);
    await prisma.boardDocument.create({
      data: { boardId, state, stateVector },
    });

    const firstUpdate = bytes(10, 20);
    const secondUpdate = bytes(30);
    await repository.insertUpdates(
      boardId,
      firstUpdate,
      'instance-1',
      sha256(firstUpdate),
    );
    await repository.insertUpdates(
      boardId,
      secondUpdate,
      'instance-1',
      sha256(secondUpdate),
    );

    const loaded = await repository.loadDocument(boardId);

    expect(hex(loaded.document?.state)).toBe(hex(state));
    expect(hex(loaded.document?.stateVector)).toBe(hex(stateVector));
    expect(loaded.updates.map((update) => hex(update.update)).sort()).toEqual(
      [hex(firstUpdate), hex(secondUpdate)].sort(),
    );
  });

  it('возвращает правки, даже если строки снапшота ещё нет', async () => {
    const boardId = newBoardId();
    const update = bytes(1, 2);
    await repository.insertUpdates(
      boardId,
      update,
      'instance-1',
      sha256(update),
    );

    const loaded = await repository.loadDocument(boardId);

    expect(loaded.document).toBeNull();
    expect(loaded.updates.map((row) => hex(row.update))).toEqual([hex(update)]);
  });

  it('не создаёт дубль при повторной вставке с тем же update_hash', async () => {
    const boardId = newBoardId();
    const update = bytes(7, 8, 9);
    const updateHash = sha256(update);

    await expect(
      repository.insertUpdates(boardId, update, 'instance-1', updateHash),
    ).resolves.toBe(true);
    await expect(
      repository.insertUpdates(boardId, update, 'instance-1', updateHash),
    ).resolves.toBe(false);

    await expect(
      prisma.boardUpdate.count({ where: { boardId } }),
    ).resolves.toBe(1);

    // Уникальность составная: тот же хэш на другой доске — это другая строка.
    const otherBoardId = newBoardId();
    await expect(
      repository.insertUpdates(otherBoardId, update, 'instance-1', updateHash),
    ).resolves.toBe(true);
  });

  it('saveDocument создаёт снапшот, если строки ещё не было', async () => {
    const boardId = newBoardId();
    const state = bytes(5, 6);
    const stateVector = bytes(7);

    await prisma.$transaction((tx) =>
      repository.saveDocument(tx, boardId, state, stateVector),
    );

    const loaded = await repository.loadDocument(boardId);
    expect(hex(loaded.document?.state)).toBe(hex(state));
    expect(hex(loaded.document?.stateVector)).toBe(hex(stateVector));
  });

  it('принимает байты Yjs в saveDocument и insertUpdates', async () => {
    const boardId = newBoardId();
    const doc = new Y.Doc();
    doc.getMap('board').set('title', 'hello');

    const state = Y.encodeStateAsUpdate(doc);
    const stateVector = Y.encodeStateVector(doc);

    await prisma.$transaction((tx) =>
      repository.saveDocument(tx, boardId, state, stateVector),
    );
    await repository.insertUpdates(boardId, state, 'instance-1', sha256(state));

    const loaded = await repository.loadDocument(boardId);
    expect(hex(loaded.document?.state)).toBe(hex(state));
    expect(hex(loaded.document?.stateVector)).toBe(hex(stateVector));
    expect(loaded.updates.map((row) => hex(row.update))).toEqual([hex(state)]);
  });

  it('компакция обновляет снапшот и удаляет только влитые строки', async () => {
    const boardId = newBoardId();
    const state = bytes(1);
    const stateVector = bytes(2);
    await prisma.boardDocument.create({
      data: { boardId, state, stateVector },
    });

    const firstUpdate = bytes(3);
    const secondUpdate = bytes(4);
    await repository.insertUpdates(
      boardId,
      firstUpdate,
      'instance-1',
      sha256(firstUpdate),
    );
    await repository.insertUpdates(
      boardId,
      secondUpdate,
      'instance-1',
      sha256(secondUpdate),
    );

    const rows = await prisma.boardUpdate.findMany({
      where: { boardId },
      orderBy: { seq: 'asc' },
      select: { seq: true },
    });
    expect(rows).toHaveLength(2);

    // Вливаем первую строку, вторую оставляем в логе.
    const compactedSeqs = rows.slice(0, 1).map((row) => row.seq);
    const newState = bytes(9, 9);
    const newStateVector = bytes(8);
    await prisma.$transaction(async (tx) => {
      await repository.saveDocument(tx, boardId, newState, newStateVector);
      await repository.deleteCompacted(tx, boardId, compactedSeqs);
    });

    const loaded = await repository.loadDocument(boardId);
    expect(hex(loaded.document?.state)).toBe(hex(newState));
    expect(hex(loaded.document?.stateVector)).toBe(hex(newStateVector));
    expect(loaded.updates.map((row) => hex(row.update))).toEqual([
      hex(secondUpdate),
    ]);
  });

  it('читает снапшот и правки из одного состояния, даже если компакция закоммитилась между запросами', async () => {
    const boardId = newBoardId();
    const oldState = bytes(1, 2);
    const oldStateVector = bytes(3);
    const oldUpdate = bytes(4);
    await prisma.boardDocument.create({
      data: { boardId, state: oldState, stateVector: oldStateVector },
    });
    await repository.insertUpdates(
      boardId,
      oldUpdate,
      'instance-1',
      sha256(oldUpdate),
    );

    let resolveFirstQuery: () => void = () => undefined;
    const firstQueryDone = new Promise<void>((resolve) => {
      resolveFirstQuery = resolve;
    });
    let allowSecondQuery: () => void = () => undefined;
    const waitForCompaction = new Promise<void>((resolve) => {
      allowSecondQuery = resolve;
    });

    // Задерживаем транзакцию загрузчика после первого запроса, чтобы
    // вклинить компакцию между SELECT снапшота и SELECT правок.
    const gated = gateFirstQuery(prisma, resolveFirstQuery, waitForCompaction);
    const gatedRepository = new CollabRepository(gated);
    const loading = gatedRepository.loadDocument(boardId);

    await firstQueryDone;

    const newState = bytes(9);
    const rows = await prisma.boardUpdate.findMany({
      where: { boardId },
      select: { seq: true },
    });

    try {
      await prisma.$transaction(async (tx) => {
        await repository.saveDocument(tx, boardId, newState, oldStateVector);
        await repository.deleteCompacted(
          tx,
          boardId,
          rows.map((row) => row.seq),
        );
      });
    } finally {
      allowSecondQuery();
    }

    const loaded = await loading;

    // Загрузчик начал транзакцию до компакции, поэтому обязан вернуть
    // старую пару «снапшот + правки», а не старый снапшот без правок.
    expect(hex(loaded.document?.state)).toBe(hex(oldState));
    expect(loaded.updates.map((row) => hex(row.update))).toEqual([
      hex(oldUpdate),
    ]);

    const afterCompaction = await repository.loadDocument(boardId);
    expect(hex(afterCompaction.document?.state)).toBe(hex(newState));
    expect(afterCompaction.updates).toHaveLength(0);
  });
});

function bytes(...values: number[]): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(values);
}

function sha256(value: Uint8Array): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(createHash('sha256').update(value).digest());
}

function hex(value: Uint8Array | null | undefined): string {
  if (value === null || value === undefined) return '';
  return Buffer.from(value).toString('hex');
}

/**
 * Проксирует PrismaService так, чтобы транзакция загрузчика остановилась
 * после первого запроса к boardDocument/boardUpdate. Это позволяет
 * детерминированно закоммитить компакцию между двумя SELECT.
 */
function gateFirstQuery(
  prisma: PrismaService,
  onFirstQueryDone: () => void,
  waitAfterFirstQuery: Promise<void>,
): PrismaService {
  let queryCount = 0;

  const interceptDelegate = (delegate: object) =>
    new Proxy(delegate, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        if (typeof value !== 'function') {
          return value;
        }
        return async (...args: unknown[]) => {
          const result: unknown = await Reflect.apply(value, target, args);
          if (++queryCount === 1) {
            onFirstQueryDone();
            await waitAfterFirstQuery;
          }
          return result;
        };
      },
    });

  const interceptTransaction = (tx: Prisma.TransactionClient) =>
    new Proxy(tx, {
      get(target, property, receiver) {
        if (property === 'boardDocument' || property === 'boardUpdate') {
          const delegate: unknown = Reflect.get(target, property, receiver);
          if (typeof delegate === 'object' && delegate !== null) {
            return interceptDelegate(delegate);
          }
        }
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

  return new Proxy(prisma, {
    get(target, property, receiver) {
      if (property === '$transaction') {
        return (
          callback: (tx: Prisma.TransactionClient) => Promise<unknown>,
          options?: {
            isolationLevel?: Prisma.TransactionIsolationLevel;
            maxWait?: number;
            timeout?: number;
          },
        ) =>
          target.$transaction(
            (tx) => callback(interceptTransaction(tx)),
            options,
          );
      }

      const value = Reflect.get(target, property, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as PrismaService;
}
