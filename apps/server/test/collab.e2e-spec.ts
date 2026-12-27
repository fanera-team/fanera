import {
  COLLAB_EVENTS,
  type ClientToServerEvents,
  type DocUpdateAck,
  type DocUpdateFailure,
  type DocUpdatePayload,
  type Role,
  type ServerToClientEvents,
  type SyncStep1Ack,
} from '@fanera/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import * as Y from 'yjs';
import { CollabAppModule } from '../src/app/collab.module.js';
import { COLLAB_LIMITS } from '../src/collab/collab-limits.js';
import { AccessTokenService } from '../src/auth/tokens/access-token.service.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { hydrate } from './fixtures/yjs.fixture.js';

// Настоящий Postgres и настоящий socket.io: проверяем AC-9.2 и протокол
// шлюза на живом соединении, а не через моки.
const EMAIL_DOMAIN = '@collab.e2e.test';
const WEB_ORIGIN = 'http://localhost:5173';
/** Сколько ждать, чтобы убедиться, что нежелательное событие не пришло. */
const QUIET_WINDOW_MS = 150;
const redis = { ping: vi.fn<() => Promise<void>>() };
/** Часы rate limiter: стоят, пока тест не сдвинет их явно. */
let rateLimiterNow = 0;

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type ConnectFailure = { message: string; data?: unknown };
type ConnectOptions = {
  token?: string;
  boardId?: string;
  origin?: string;
};

describe('Collab-шлюз (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessTokens: AccessTokenService;
  let url: string;

  beforeAll(async () => {
    redis.ping.mockResolvedValue(undefined);
    vi.spyOn(performance, 'now').mockImplementation(() => rateLimiterNow);

    const moduleRef = await Test.createTestingModule({
      imports: [CollabAppModule],
    })
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();

    app = moduleRef.createNestApplication();
    await app.listen(0);

    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `http://localhost:${port}/collab`;

    prisma = app.get(PrismaService);
    accessTokens = app.get(AccessTokenService);
  });

  afterEach(async () => {
    // Порядок важен из-за FK: ссылки → участники доски → доски → воркспейсы → пользователи.
    const user = { email: { endsWith: EMAIL_DOMAIN } };

    await prisma.boardLinkMember.deleteMany({ where: { user } });
    await prisma.shareLink.deleteMany({ where: { creator: user } });
    await prisma.boardMember.deleteMany({ where: { user } });
    await prisma.board.deleteMany({ where: { owner: user } });
    await prisma.workspaceMember.deleteMany({
      where: { OR: [{ user }, { workspace: { owner: user } }] },
    });
    await prisma.workspace.deleteMany({ where: { owner: user } });
    await prisma.user.deleteMany({ where: user });
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  const sockets: ClientSocket[] = [];

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.close();
  });

  // --- фикстуры ---

  async function createUser(name: string) {
    const user = await prisma.user.create({
      data: { email: `${randomUUID()}${EMAIL_DOMAIN}`, name },
    });
    return { ...user, token: await accessTokens.issue(user.id) };
  }

  async function createBoardWithMembers(
    members: { userId: string; role: Role }[],
  ) {
    const owner = await createUser('Owner');
    const workspace = await prisma.workspace.create({
      data: { name: 'Команда', ownerId: owner.id },
    });
    await prisma.workspaceMember.create({
      data: { workspaceId: workspace.id, userId: owner.id, role: 'owner' },
    });
    for (const member of members) {
      await prisma.workspaceMember.create({
        data: { workspaceId: workspace.id, ...member },
      });
    }
    const board = await prisma.board.create({
      data: { workspaceId: workspace.id, ownerId: owner.id, title: 'Доска' },
    });

    return { owner, board };
  }

  // --- подключение ---

  function connect(options: ConnectOptions): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
      const socket: ClientSocket = io(url, {
        path: '/collab/socket.io',
        transports: ['websocket'],
        auth: { token: options.token },
        query: { boardId: options.boardId },
        extraHeaders: { origin: options.origin ?? WEB_ORIGIN },
      });
      sockets.push(socket);

      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', (error) => {
        socket.close();
        reject(
          Object.assign(new Error(error.message), {
            data: (error as Error & { data?: unknown }).data,
          }),
        );
      });
    });
  }

  function connectMember(
    user: { token: string },
    boardId: string,
  ): Promise<ClientSocket> {
    return connect({ token: user.token, boardId });
  }

  async function connectExpectError(
    options: ConnectOptions,
  ): Promise<ConnectFailure> {
    const failure = await connect(options).then(
      () => {
        throw new Error('подключение не должно было пройти');
      },
      (error: Error & { data?: unknown }) => error,
    );

    return { message: failure.message, data: failure.data };
  }

  // --- события ---

  function syncStep1(
    socket: ClientSocket,
    stateVector: Uint8Array,
  ): Promise<SyncStep1Ack> {
    return new Promise((resolve) =>
      socket.emit(COLLAB_EVENTS.syncStep1, { stateVector }, resolve),
    );
  }

  function docUpdate(
    socket: ClientSocket,
    update: Uint8Array,
  ): Promise<DocUpdateAck> {
    return new Promise((resolve) =>
      socket.emit(COLLAB_EVENTS.docUpdate, { update }, resolve),
    );
  }

  function nextDocUpdate(socket: ClientSocket): Promise<DocUpdatePayload> {
    return new Promise((resolve) =>
      socket.once(COLLAB_EVENTS.docUpdate, resolve),
    );
  }

  function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Подписывается до действия и проверяет, что событие не пришло ни на один
   * из сокетов.
   */
  async function expectNoEvent(
    sockets: ClientSocket | ClientSocket[],
    event: keyof ServerToClientEvents,
    action: () => Promise<unknown>,
  ): Promise<void> {
    const targets = Array.isArray(sockets) ? sockets : [sockets];
    const received = targets.map(() => vi.fn());
    targets.forEach((socket, index) => socket.on(event, received[index]));
    try {
      await action();
      await delay(QUIET_WINDOW_MS);
    } finally {
      targets.forEach((socket, index) => socket.off(event, received[index]));
    }

    for (const spy of received) expect(spy).not.toHaveBeenCalled();
  }

  /** Правка с одним стикером в корневой карте доски. */
  function stickerUpdate(text: string): Uint8Array {
    const doc = new Y.Doc();
    doc.getMap('board').set('sticker', text);
    return Y.encodeStateAsUpdate(doc);
  }

  function stateVector(): Uint8Array {
    return Y.encodeStateVector(new Y.Doc());
  }

  /** Успешный ответ `sync:step1` содержит update и stateVector сервера. */
  function syncUpdate(ack: SyncStep1Ack): Uint8Array {
    if (!('update' in ack)) {
      throw new Error(`sync:step1 failed: ${ack.code}`);
    }
    return ack.update;
  }

  function boardValue(update: Uint8Array, key: string): unknown {
    return hydrate(update).getMap('board').get(key);
  }

  // --- тесты ---

  it('AC-9.2: отклоняет подключение без токена, с чужим Origin и на чужую доску', async () => {
    const stranger = await createUser('Stranger');
    const { board } = await createBoardWithMembers([]);

    await expect(
      connectExpectError({ boardId: board.id }),
    ).resolves.toMatchObject({ data: { code: 'UNAUTHORIZED' } });

    await expect(
      connectExpectError({
        token: stranger.token,
        boardId: board.id,
        origin: 'https://evil.example',
      }),
    ).resolves.toMatchObject({ data: { code: 'FORBIDDEN' } });

    await expect(
      connectExpectError({ token: stranger.token, boardId: 'not-a-uuid' }),
    ).resolves.toMatchObject({ data: { code: 'INVALID_REQUEST' } });

    // Доска существует, но stranger не участник: NOT_FOUND, а не FORBIDDEN.
    await expect(
      connectExpectError({
        token: stranger.token,
        boardId: board.id,
      }),
    ).resolves.toMatchObject({ data: { code: 'NOT_FOUND' } });
  });

  it('AC-9.2: viewer получает FORBIDDEN на doc:update, правка не применяется и не рассылается', async () => {
    const viewer = await createUser('Viewer');
    const { owner, board } = await createBoardWithMembers([
      { userId: viewer.id, role: 'viewer' },
    ]);
    const ownerSocket = await connectMember(owner, board.id);
    const viewerSocket = await connectMember(viewer, board.id);

    await expectNoEvent(ownerSocket, COLLAB_EVENTS.docUpdate, async () => {
      await expect(
        docUpdate(viewerSocket, stickerUpdate('viewer')),
      ).resolves.toEqual({ ok: false, code: 'FORBIDDEN' });
    });

    // Документ на сервере пуст: правка viewer'а не применилась.
    const sync = await syncStep1(ownerSocket, stateVector());
    expect(sync).toMatchObject({ n: 0 });
    expect(hydrate(syncUpdate(sync)).getMap('board').size).toBe(0);
  });

  it('editor применяет правку, рассылает её в комнату доски и выдаёт номер', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { owner, board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const ownerSocket = await connectMember(owner, board.id);
    const editorSocket = await connectMember(editor, board.id);
    const viewerSocket = await connectMember(viewer, board.id);

    const sent = stickerUpdate('editor');
    const toViewer = nextDocUpdate(viewerSocket);
    const toOwner = nextDocUpdate(ownerSocket);
    // Отправителю приходит ack, а не событие о собственной правке.
    await expectNoEvent(editorSocket, COLLAB_EVENTS.docUpdate, async () => {
      await expect(docUpdate(editorSocket, sent)).resolves.toEqual({
        ok: true,
        n: 1,
      });
    });

    // Все в комнате доски, кроме отправителя, получили ту же правку.
    const [viewerUpdate, ownerUpdate] = await Promise.all([toViewer, toOwner]);
    for (const broadcast of [viewerUpdate, ownerUpdate]) {
      expect(boardValue(broadcast.update, 'sticker')).toBe('editor');
    }
  });

  it('boardId в другом регистре попадает в ту же комнату и тот же документ', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const editorSocket = await connectMember(editor, board.id);
    const viewerSocket = await connect({
      token: viewer.token,
      boardId: board.id.toUpperCase(),
    });

    const toViewer = nextDocUpdate(viewerSocket);
    await expect(
      docUpdate(editorSocket, stickerUpdate('case')),
    ).resolves.toEqual({
      ok: true,
      n: 1,
    });

    const broadcast = await toViewer;
    expect(boardValue(broadcast.update, 'sticker')).toBe('case');
  });

  it('sync:step1 доступен viewer и возвращает содержимое вместе с номером', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const editorSocket = await connectMember(editor, board.id);
    const viewerSocket = await connectMember(viewer, board.id);

    await docUpdate(editorSocket, stickerUpdate('sync'));

    const sync = await syncStep1(viewerSocket, stateVector());
    expect(sync).toMatchObject({ n: 1 });
    const serverUpdate = syncUpdate(sync);
    expect(boardValue(serverUpdate, 'sticker')).toBe('sync');

    // Неизменившийся state vector: сервер отдаёт пустой дифф.
    const serverState = Y.encodeStateVector(hydrate(serverUpdate));
    const empty = await syncStep1(viewerSocket, serverState);
    expect(syncUpdate(empty).byteLength).toBeLessThan(4);
  });

  it('битый state vector и payload без update не рвут соединение', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const socket = await connectMember(owner, board.id);

    // Обрезанный varint: Yjs не может его прочитать.
    await expect(syncStep1(socket, new Uint8Array([128]))).resolves.toEqual({
      ok: false,
      code: 'INVALID_UPDATE',
    });

    await expect(
      new Promise<DocUpdateAck>((resolve) =>
        // Клиент может прислать что угодно: типы проверяет только сервер.
        socket.emit(
          COLLAB_EVENTS.docUpdate,
          { wrong: true } as unknown as DocUpdatePayload,
          resolve,
        ),
      ),
    ).resolves.toMatchObject({ ok: false, code: 'INVALID_UPDATE' });

    // Валидная структура с обрезанным хвостом: отказ не оставляет в документе
    // частично применённую правку.
    const broken = stickerUpdate('broken').slice(0, -1);
    await expect(docUpdate(socket, broken)).resolves.toEqual({
      ok: false,
      n: 0,
      code: 'INVALID_UPDATE',
    });

    // Соединение живо: следующий запрос проходит, документ пуст.
    const after = await syncStep1(socket, stateVector());
    expect(after).toMatchObject({ n: 0 });
    expect(hydrate(syncUpdate(after)).getMap('board').size).toBe(0);
  });

  it('RATE_LIMITED: больше burst правок подряд отклоняются с актуальным n', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const socket = await connectMember(owner, board.id);
    const update = stickerUpdate('burst');
    const burst = COLLAB_LIMITS.docUpdate.burst;

    const results = await Promise.all(
      Array.from({ length: burst + 1 }, () => docUpdate(socket, update)),
    );

    const rejected = results.filter(
      (result): result is DocUpdateFailure => !result.ok,
    );
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
    expect(rejected[0].n).toBe(burst);
  });

  it('TOO_LARGE: doc:update больше 512 КБ отклоняется с актуальным n', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const socket = await connectMember(owner, board.id);

    const oversized = new Uint8Array(COLLAB_LIMITS.docUpdate.maxBytes + 1);
    await expect(docUpdate(socket, oversized)).resolves.toEqual({
      ok: false,
      n: 0,
      code: 'TOO_LARGE',
    });

    // Соединение живо, следующая корректная правка применяется.
    await expect(docUpdate(socket, stickerUpdate('small'))).resolves.toEqual({
      ok: true,
      n: 1,
    });
  });
});
