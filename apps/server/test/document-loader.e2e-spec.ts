import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { createHash, randomUUID } from 'node:crypto';
import * as Y from 'yjs';
import { CollabStorageModule } from '../src/collab/collab-storage.module.js';
import { CollabRepository } from '../src/collab/collab.repository.js';
import { DocumentLoader } from '../src/collab/document-loader.service.js';
import { envSchema } from '../src/config/env.schema.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { gateFirstQuery } from './fixtures/gate-first-query.js';

// Настоящий Postgres и настоящие правки Yjs.
describe('DocumentLoader (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: CollabRepository;
  let loader: DocumentLoader;
  let boardId: string;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          validationSchema: envSchema,
        }),
        CollabStorageModule,
      ],
    }).compile();
    await moduleRef.init();

    prisma = moduleRef.get(PrismaService);
    repository = moduleRef.get(CollabRepository);
    loader = moduleRef.get(DocumentLoader);
  });

  beforeEach(() => {
    boardId = randomUUID();
  });

  afterEach(async () => {
    await prisma.boardUpdate.deleteMany({ where: { boardId } });
    await prisma.boardDocument.deleteMany({ where: { boardId } });
  });

  afterAll(async () => moduleRef.close());

  /** Эталон и правки, из которых он получился: по одной на операцию. */
  function editBoard() {
    const expected = new Y.Doc();
    const updates: Uint8Array[] = [];
    expected.on('update', (update: Uint8Array) => updates.push(update));

    const board = expected.getMap('board');
    board.set('first', 'в снапшоте');
    board.set('second', 'в логе');
    board.delete('first');
    board.set('third', 'в логе');

    return { expected, updates };
  }

  async function insert(update: Uint8Array): Promise<void> {
    await repository.insertUpdates(
      boardId,
      update,
      'instance-1',
      createHash('sha256').update(update).digest(),
    );
  }

  async function saveSnapshot(update: Uint8Array): Promise<void> {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, update);
    await prisma.$transaction((tx) =>
      repository.saveDocument(
        tx,
        boardId,
        Y.encodeStateAsUpdate(doc),
        Y.encodeStateVector(doc),
      ),
    );
  }

  /** Компакция по deep-dive §7; джоба появится в #89. */
  async function compact(): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const snapshot = await tx.boardDocument.findUniqueOrThrow({
        where: { boardId },
      });
      const rows = await tx.boardUpdate.findMany({ where: { boardId } });

      const doc = new Y.Doc();
      Y.applyUpdate(doc, snapshot.state);
      for (const row of rows) Y.applyUpdate(doc, row.update);

      await repository.saveDocument(
        tx,
        boardId,
        Y.encodeStateAsUpdate(doc),
        Y.encodeStateVector(doc),
      );
      await repository.deleteCompacted(
        tx,
        boardId,
        rows.map((row) => row.seq),
      );
    });
  }

  /** Y.snapshot сравнивает и вставки, и удаления; state vector — только вставки. */
  function expectSameDocument(actual: Y.Doc, expected: Y.Doc): void {
    expect(actual.getMap('board').toJSON()).toEqual(
      expected.getMap('board').toJSON(),
    );
    expect(Y.equalSnapshots(Y.snapshot(actual), Y.snapshot(expected))).toBe(
      true,
    );
  }

  it('для доски без строк в БД возвращает пустой документ', async () => {
    const doc = await loader.load(boardId);

    expect(doc.getMap('board').size).toBe(0);
  });

  it('собирает документ из снапшота и лога в любом порядке строк', async () => {
    const { expected, updates } = editBoard();
    const [first, ...rest] = updates;
    await saveSnapshot(first);
    for (const update of rest.reverse()) await insert(update);

    expectSameDocument(await loader.load(boardId), expected);
  });

  it('AC-8.5: компакция между чтением снапшота и лога не теряет правки', async () => {
    const { expected, updates } = editBoard();
    const [first, ...rest] = updates;
    await saveSnapshot(first);
    for (const update of rest) await insert(update);

    let snapshotRead: () => void = () => undefined;
    const onSnapshotRead = new Promise<void>((resolve) => {
      snapshotRead = resolve;
    });
    let resume: () => void = () => undefined;
    const paused = new Promise<void>((resolve) => {
      resume = resolve;
    });

    const loading = new DocumentLoader(
      new CollabRepository(gateFirstQuery(prisma, snapshotRead, paused)),
    ).load(boardId);
    await onSnapshotRead;
    try {
      await compact();
    } finally {
      resume();
    }

    expectSameDocument(await loading, expected);
    // Компакция действительно прошла в паузу: лог пуст, документ тот же.
    await expect(
      prisma.boardUpdate.count({ where: { boardId } }),
    ).resolves.toBe(0);
    expectSameDocument(await loader.load(boardId), expected);
  });

  it('нечитаемая строка лога — ошибка, а не доска без части правок', async () => {
    await insert(new Uint8Array([255]));

    await expect(loader.load(boardId)).rejects.toThrow(boardId);
  });
});
