import {
  COLLAB_EVENTS,
  type AwarenessUpdateEvent,
  type ClientToServerEvents,
  type DocUpdateAck,
  type DocUpdateFailure,
  type DocUpdatePayload,
  type PresenceSnapshot,
  type Role,
  type ServerToClientEvents,
  type SyncChunkAck,
  type SyncChunkPayload,
  type SyncStep1Ack,
} from '@fanera/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  connect as connectTcp,
  createServer,
  type AddressInfo,
  type Socket as TcpSocket,
} from 'node:net';
import { io, type Socket } from 'socket.io-client';
import * as Y from 'yjs';
import { CollabAppModule } from '../src/app/collab.module.js';
import { COLLAB_LIMITS } from '../src/collab/collab-limits.js';
import { AccessTokenService } from '../src/auth/tokens/access-token.service.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import {
  awarenessUpdate,
  decodeAwareness,
} from './fixtures/awareness.fixture.js';
import { hydrate } from './fixtures/yjs.fixture.js';

// Настоящий Postgres и настоящий socket.io: проверяем AC-9.2 и протокол
// шлюза на живом соединении, а не через моки.
const EMAIL_DOMAIN = '@collab.e2e.test';
const WEB_ORIGIN = 'http://localhost:5173';
/** Сколько ждать, чтобы убедиться, что нежелательное событие не пришло. */
const QUIET_WINDOW_MS = 150;
/** Сдвиг управляемых часов, достаточный для восстановления токена rate limit. */
const RATE_REFILL_MS = 100;
const redis = { ping: vi.fn<() => Promise<void>>() };
/** Часы rate limiter: стоят, пока тест не сдвинет их явно. */
let rateLimiterNow = 0;

function advanceRateLimiterClock(ms: number): void {
  rateLimiterNow += ms;
}

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type ConnectFailure = { message: string; data?: unknown };
type ConnectOptions = {
  token?: string;
  boardId?: string;
  origin?: string;
  /** Адрес сервера; по умолчанию прямой, можно подставить прокси. */
  endpoint?: string;
};

describe('Collab-шлюз (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessTokens: AccessTokenService;
  let url: string;
  let serverPort: number;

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
    serverPort = port;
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

  function connect(
    options: ConnectOptions,
    onCreated?: (socket: ClientSocket) => void,
  ): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
      const socket: ClientSocket = io(options.endpoint ?? url, {
        path: '/collab/socket.io',
        transports: ['websocket'],
        auth: { token: options.token },
        query: { boardId: options.boardId },
        extraHeaders: { origin: options.origin ?? WEB_ORIGIN },
      });
      sockets.push(socket);
      onCreated?.(socket);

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

  async function connectWithPresence(options: ConnectOptions): Promise<{
    socket: ClientSocket;
    snapshots: PresenceSnapshot[];
  }> {
    let snapshots: PresenceSnapshot[] = [];
    const socket = await connect(options, (created) => {
      snapshots = trackPresence(created);
    });
    return { socket, snapshots };
  }

  async function connectExpectError(
    options: Omit<ConnectOptions, 'endpoint'>,
  ): Promise<ConnectFailure> {
    const failure = await connect(options).then(
      () => {
        throw new Error('подключение не должно было пройти');
      },
      (error: Error & { data?: unknown }) => error,
    );

    return { message: failure.message, data: failure.data };
  }

  /**
   * TCP-прокси до collab-сервера. После breakConnection пакеты клиента
   * перестают доходить до сервера, а соединение остаётся открытым —
   * так выглядит молчаливый обрыв сети без close-фрейма.
   */
  async function createSilentBreakProxy(targetPort: number) {
    let clientTrafficAllowed = true;
    const connections: Array<{ client: TcpSocket; upstream: TcpSocket }> = [];

    const server = createServer((client) => {
      const upstream = connectTcp(targetPort, '127.0.0.1');
      connections.push({ client, upstream });

      client.on('data', (chunk) => {
        if (clientTrafficAllowed) upstream.write(chunk);
      });
      upstream.on('data', (chunk) => {
        if (!client.destroyed) client.write(chunk);
      });

      const destroyBoth = () => {
        client.destroy();
        upstream.destroy();
      };
      client.on('error', destroyBoth);
      upstream.on('error', destroyBoth);
      client.on('close', () => upstream.destroy());
      upstream.on('close', () => client.destroy());
    });

    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const { port } = server.address() as AddressInfo;

    return {
      port,
      breakConnection: () => {
        clientTrafficAllowed = false;
      },
      close: () =>
        new Promise<void>((resolve) => {
          for (const { client, upstream } of connections) {
            client.destroy();
            upstream.destroy();
          }
          server.close(() => resolve());
        }),
    };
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

  /** Обновление курсора одного awareness-клиента. */
  function cursorUpdate(clientID: number, x: number, y: number): Uint8Array {
    return awarenessUpdate([[clientID, 1, { cursor: { x, y } }]]);
  }

  /** Правка с одним стикером в корневой карте доски. */
  function stickerUpdate(text: string): Uint8Array {
    const doc = new Y.Doc();
    doc.getMap('board').set('sticker', text);
    return Y.encodeStateAsUpdate(doc);
  }

  /** Правка с большим строковым значением в карте доски. */
  function blobUpdate(blob: string): Uint8Array {
    const doc = new Y.Doc();
    doc.getMap('board').set('blob', blob);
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

  function syncChunk(
    socket: ClientSocket,
    payload: SyncChunkPayload,
  ): Promise<SyncChunkAck> {
    return new Promise((resolve) =>
      socket.emit(COLLAB_EVENTS.syncChunk, payload, resolve),
    );
  }

  function chunkPayload(
    bytes: Uint8Array,
    overrides: Partial<
      Pick<SyncChunkPayload, 'transferId' | 'index' | 'total'>
    > = {},
  ): SyncChunkPayload {
    return {
      transferId: randomUUID(),
      index: 0,
      total: 1,
      bytes,
      ...overrides,
    };
  }

  function chunkUpdate(
    update: Uint8Array,
    transferId = randomUUID(),
  ): SyncChunkPayload[] {
    const chunkSize = COLLAB_LIMITS.transfer.chunkMaxBytes;
    const total = Math.ceil(update.byteLength / chunkSize);
    return Array.from({ length: total }, (_, index) => ({
      transferId,
      index,
      total,
      bytes: update.slice(index * chunkSize, (index + 1) * chunkSize),
    }));
  }

  /** Отправляет update кусками, проверяет ack промежуточных, отдаёт последний. */
  async function sendChunks(
    socket: ClientSocket,
    update: Uint8Array,
    transferId = randomUUID(),
  ): Promise<SyncChunkAck | undefined> {
    let lastAck: SyncChunkAck | undefined;
    for (const chunk of chunkUpdate(update, transferId)) {
      lastAck = await syncChunk(socket, chunk);
      if (chunk.index < chunk.total - 1) {
        expect(lastAck).toEqual({ ok: true, next: chunk.index + 1 });
      }
    }
    return lastAck;
  }

  function awarenessItems(event: AwarenessUpdateEvent) {
    return Array.isArray(event) ? event : [event];
  }

  function trackPresence(socket: ClientSocket): PresenceSnapshot[] {
    const snapshots: PresenceSnapshot[] = [];
    socket.on(COLLAB_EVENTS.presenceSnapshot, (snapshot) =>
      snapshots.push(snapshot),
    );
    return snapshots;
  }

  function snapshotWithUsers(
    snapshots: PresenceSnapshot[],
    count: number,
  ): PresenceSnapshot | undefined {
    return snapshots.find((snapshot) => snapshot.users.length === count);
  }

  function nextAwareness(socket: ClientSocket): Promise<AwarenessUpdateEvent> {
    return new Promise((resolve) =>
      socket.once(COLLAB_EVENTS.awarenessUpdate, resolve),
    );
  }

  async function waitUntil<T>(
    read: () => T | undefined,
    timeoutMs = 2000,
  ): Promise<T> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const value = read();
      if (value !== undefined) return value;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('ожидаемое событие не пришло');
  }

  function elementsUpdate(ids: string[]): Uint8Array {
    const doc = new Y.Doc();
    const elements = doc.getMap<Y.Map<string>>('elements');
    for (const id of ids) {
      const element = new Y.Map<string>();
      element.set('id', id);
      elements.set(id, element);
    }
    return Y.encodeStateAsUpdate(doc);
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

  it('AC-4.3: presence:snapshot содержит участников, awareness несёт userId автора', async () => {
    const viewer = await createUser('Viewer');
    const { owner, board } = await createBoardWithMembers([
      { userId: viewer.id, role: 'viewer' },
    ]);

    const { socket: ownerSocket, snapshots: ownerSnapshots } =
      await connectWithPresence({ token: owner.token, boardId: board.id });
    const { socket: viewerSocket, snapshots: viewerSnapshots } =
      await connectWithPresence({ token: viewer.token, boardId: board.id });

    const ownerUsers = await waitUntil(
      () => snapshotWithUsers(ownerSnapshots, 2)?.users,
    );
    const viewerUsers = await waitUntil(
      () => snapshotWithUsers(viewerSnapshots, 2)?.users,
    );
    for (const users of [ownerUsers, viewerUsers]) {
      expect(users).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            userId: owner.id,
            name: 'Owner',
            avatarUrl: null,
            role: 'owner',
          }),
          expect.objectContaining({
            userId: viewer.id,
            name: 'Viewer',
            avatarUrl: null,
            role: 'viewer',
          }),
        ]),
      );
      for (const user of users) {
        expect(user.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }

    const received = nextAwareness(ownerSocket);
    viewerSocket.emit(COLLAB_EVENTS.awarenessUpdate, {
      update: cursorUpdate(7001, 10, 20),
    });

    const event = await received;
    const own = awarenessItems(event).find((item) => item.userId === viewer.id);
    expect(own).toBeDefined();
    expect(own && decodeAwareness(own.update)).toEqual([
      { clientID: 7001, clock: 1, state: { cursor: { x: 10, y: 20 } } },
    ]);
  });

  it('AC-4.4: закрытая вкладка пропадает из presence и awareness', async () => {
    const viewer = await createUser('Viewer');
    const { owner, board } = await createBoardWithMembers([
      { userId: viewer.id, role: 'viewer' },
    ]);

    const { socket: ownerSocket, snapshots } = await connectWithPresence({
      token: owner.token,
      boardId: board.id,
    });
    const viewerSocket = await connectMember(viewer, board.id);

    await waitUntil(() => snapshotWithUsers(snapshots, 2));

    const cursorReceived = nextAwareness(ownerSocket);
    viewerSocket.emit(COLLAB_EVENTS.awarenessUpdate, {
      update: cursorUpdate(7002, 1, 1),
    });
    await cursorReceived;

    // В snapshots уже лежат начальный снимок с одним owner и снимок с двумя
    // участниками — после закрытия смотрим только новые снимки.
    const snapshotsBeforeLeave = snapshots.length;
    const removalReceived = nextAwareness(ownerSocket);
    viewerSocket.close();

    const afterLeave = await waitUntil(() =>
      snapshots
        .slice(snapshotsBeforeLeave)
        .find(
          (snapshot) =>
            snapshot.users.length === 1 &&
            snapshot.users[0].userId === owner.id,
        ),
    );
    expect(afterLeave.users.map((user) => user.userId)).toEqual([owner.id]);

    const removal = await removalReceived;
    const item = awarenessItems(removal).find(
      (entry) => entry.userId === viewer.id,
    );
    expect(item).toBeDefined();
    expect(item && decodeAwareness(item.update)).toEqual([
      { clientID: 7002, clock: 1, state: null },
    ]);
  });

  it('новый участник получает текущие awareness-состояния доски', async () => {
    const viewer = await createUser('Viewer');
    const late = await createUser('Late');
    const { owner, board } = await createBoardWithMembers([
      { userId: viewer.id, role: 'viewer' },
      { userId: late.id, role: 'viewer' },
    ]);
    const ownerSocket = await connectMember(owner, board.id);
    const viewerSocket = await connectMember(viewer, board.id);

    const receivedByOwner = nextAwareness(ownerSocket);
    viewerSocket.emit(COLLAB_EVENTS.awarenessUpdate, {
      update: cursorUpdate(7003, 3, 4),
    });
    await receivedByOwner;

    const lateEvents: AwarenessUpdateEvent[] = [];
    await connect({ token: late.token, boardId: board.id }, (socket) => {
      socket.on(COLLAB_EVENTS.awarenessUpdate, (event) =>
        lateEvents.push(event),
      );
    });
    const event = await waitUntil(() =>
      lateEvents.find((item) =>
        awarenessItems(item).some((entry) => entry.userId === viewer.id),
      ),
    );
    const item = awarenessItems(event).find(
      (entry) => entry.userId === viewer.id,
    );
    expect(item && decodeAwareness(item.update)).toEqual([
      { clientID: 7003, clock: 1, state: { cursor: { x: 3, y: 4 } } },
    ]);
  });

  it('отбрасывает awareness:update больше лимита размера', async () => {
    const viewer = await createUser('Viewer');
    const { owner, board } = await createBoardWithMembers([
      { userId: viewer.id, role: 'viewer' },
    ]);
    const ownerSocket = await connectMember(owner, board.id);
    const viewerSocket = await connectMember(viewer, board.id);

    const oversized = awarenessUpdate([
      [
        9001,
        1,
        {
          cursor: { x: 1, y: 1 },
          padding: 'x'.repeat(COLLAB_LIMITS.awareness.maxBytes),
        },
      ],
    ]);
    expect(oversized.byteLength).toBeGreaterThan(
      COLLAB_LIMITS.awareness.maxBytes,
    );

    await expectNoEvent(
      ownerSocket,
      COLLAB_EVENTS.awarenessUpdate,
      async () => {
        viewerSocket.emit(COLLAB_EVENTS.awarenessUpdate, {
          update: oversized,
        });
      },
    );

    // Следующий корректный update проходит: сокет и awareness живы.
    const next = nextAwareness(ownerSocket);
    viewerSocket.emit(COLLAB_EVENTS.awarenessUpdate, {
      update: cursorUpdate(9002, 1, 1),
    });
    const event = await next;
    expect(
      awarenessItems(event).some((item) => item.userId === viewer.id),
    ).toBe(true);
  });

  it('в большой комнате awareness разных авторов приходит одной пачкой', async () => {
    // Owner добавляет +1 к числу людей, поэтому участников ровно порог.
    const memberCount = COLLAB_LIMITS.awareness.batchThreshold;
    const members = await Promise.all(
      Array.from({ length: memberCount }, (_, index) =>
        createUser(`Member ${index}`),
      ),
    );
    const { owner, board } = await createBoardWithMembers(
      members.map((member) => ({ userId: member.id, role: 'viewer' as const })),
    );

    const { socket: ownerSocket, snapshots } = await connectWithPresence({
      token: owner.token,
      boardId: board.id,
    });
    const memberSockets = await Promise.all(
      members.map((member) => connectMember(member, board.id)),
    );
    await waitUntil(() => snapshotWithUsers(snapshots, memberCount + 1));

    const events: AwarenessUpdateEvent[] = [];
    ownerSocket.on(COLLAB_EVENTS.awarenessUpdate, (event) =>
      events.push(event),
    );

    memberSockets[0].emit(COLLAB_EVENTS.awarenessUpdate, {
      update: cursorUpdate(12001, 1, 1),
    });
    memberSockets[1].emit(COLLAB_EVENTS.awarenessUpdate, {
      update: cursorUpdate(12002, 2, 2),
    });

    await waitUntil(() => (events.length >= 1 ? events : undefined));
    await delay(QUIET_WINDOW_MS);

    expect(events).toHaveLength(1);
    expect(Array.isArray(events[0])).toBe(true);
    expect(awarenessItems(events[0]).map((item) => item.userId)).toEqual(
      expect.arrayContaining([members[0].id, members[1].id]),
    );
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

  it('sync:chunk списывает токен rate limit на каждом куске', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const socket = await connectMember(owner, board.id);
    const update = stickerUpdate('burst');
    const payload = chunkPayload(new Uint8Array([1]), { total: 2 });

    const updates = Array.from({ length: COLLAB_LIMITS.docUpdate.burst }, () =>
      docUpdate(socket, update),
    );
    const chunk = syncChunk(socket, payload);

    const [updateResults, chunkAck] = await Promise.all([
      Promise.all(updates),
      chunk,
    ]);
    expect(updateResults.every((result) => result.ok)).toBe(true);
    expect(chunkAck).toEqual({ ok: false, code: 'RATE_LIMITED' });

    // Токен восстановился — тот же кусок принимается.
    advanceRateLimiterClock(RATE_REFILL_MS);
    await expect(syncChunk(socket, payload)).resolves.toEqual({
      ok: true,
      next: 1,
    });
  });

  it('RATE_LIMITED на куске активной передачи не сбрасывает её', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const socket = await connectMember(owner, board.id);
    const transferId = randomUUID();
    const update = blobUpdate('chunked-'.repeat(100));
    const part = Math.ceil(update.byteLength / 3);
    const first = chunkPayload(update.slice(0, part), {
      transferId,
      index: 0,
      total: 3,
    });
    const second = chunkPayload(update.slice(part, part * 2), {
      transferId,
      index: 1,
      total: 3,
    });
    const third = chunkPayload(update.slice(part * 2), {
      transferId,
      index: 2,
      total: 3,
    });

    await expect(syncChunk(socket, first)).resolves.toEqual({
      ok: true,
      next: 1,
    });

    // Тратим оставшиеся токены и получаем RATE_LIMITED на втором куске.
    const spent = Array.from(
      { length: COLLAB_LIMITS.docUpdate.burst - 1 },
      () => docUpdate(socket, stickerUpdate('spent')),
    );
    const results = await Promise.all(spent);
    expect(results.every((result) => result.ok)).toBe(true);
    await expect(syncChunk(socket, second)).resolves.toEqual({
      ok: false,
      code: 'RATE_LIMITED',
    });

    // Передача жива: после паузы тот же кусок принимается, затем последний.
    advanceRateLimiterClock(RATE_REFILL_MS);
    await expect(syncChunk(socket, second)).resolves.toEqual({
      ok: true,
      next: 2,
    });
    await expect(syncChunk(socket, third)).resolves.toEqual({
      ok: true,
      n: COLLAB_LIMITS.docUpdate.burst,
    });
  });

  it('битый payload sync:chunk сбрасывает активную передачу', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const socket = await connectMember(owner, board.id);
    const transferId = randomUUID();

    await expect(
      syncChunk(
        socket,
        chunkPayload(new Uint8Array([1, 2]), { transferId, total: 2 }),
      ),
    ).resolves.toEqual({ ok: true, next: 1 });

    // Нарушение схемы (index >= total): отказ и сброс передачи.
    await expect(
      syncChunk(
        socket,
        chunkPayload(new Uint8Array([3]), { transferId, index: 2, total: 2 }),
      ),
    ).resolves.toEqual({ ok: false, code: 'INVALID_UPDATE' });

    // Новая передача начинается сразу, без второго INVALID_UPDATE.
    await expect(
      syncChunk(socket, chunkPayload(stickerUpdate('fresh'))),
    ).resolves.toEqual({ ok: true, n: 1 });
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

  it('AC-7.5: большой update доходит кусками sync:chunk и сходится у других', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const editorSocket = await connectMember(editor, board.id);
    const viewerSocket = await connectMember(viewer, board.id);

    const blob = 'x'.repeat(1_500_000);
    const update = blobUpdate(blob);
    expect(update.byteLength).toBeGreaterThan(1_000_000);

    const received = nextDocUpdate(viewerSocket);
    const lastAck = await sendChunks(editorSocket, update);
    expect(lastAck).toEqual({ ok: true, n: 1 });

    const broadcast = await received;
    expect(boardValue(broadcast.update, 'blob')).toBe(blob);
  });

  it('AC-7.5: после обрыва посреди передачи куски отправляются заново с новым transferId', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const firstSocket = await connectMember(editor, board.id);
    const viewerSocket = await connectMember(viewer, board.id);

    const blob = 'y'.repeat(1_500_000);
    const update = blobUpdate(blob);
    const firstChunks = chunkUpdate(update);

    await expect(syncChunk(firstSocket, firstChunks[0])).resolves.toEqual({
      ok: true,
      next: 1,
    });
    firstSocket.close();

    const secondSocket = await connectMember(editor, board.id);
    const received = nextDocUpdate(viewerSocket);
    const lastAck = await sendChunks(secondSocket, update, randomUUID());
    expect(lastAck).toEqual({ ok: true, n: 1 });

    const broadcast = await received;
    expect(boardValue(broadcast.update, 'blob')).toBe(blob);
  });

  it('viewer получает FORBIDDEN на sync:chunk', async () => {
    const viewer = await createUser('Viewer');
    const { board } = await createBoardWithMembers([
      { userId: viewer.id, role: 'viewer' },
    ]);
    const viewerSocket = await connectMember(viewer, board.id);

    const ack = await syncChunk(
      viewerSocket,
      chunkPayload(new Uint8Array([1, 2, 3])),
    );
    expect(ack).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('AC-2.4: при жёстком лимите 20 000 элементов новый элемент удаляется починкой', async () => {
    const editor = await createUser('Editor');
    const { owner, board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
    ]);
    const ownerSocket = await connectMember(owner, board.id);
    const editorSocket = await connectMember(editor, board.id);
    const hardLimit = COLLAB_LIMITS.elements.hardLimit;

    const ids = Array.from({ length: hardLimit }, (_, index) => `e${index}`);
    const seed = elementsUpdate(ids);
    const seedReceived = new Promise<DocUpdatePayload>((resolve) => {
      ownerSocket.once(COLLAB_EVENTS.docUpdate, resolve);
    });
    const seedAck = await sendChunks(editorSocket, seed);
    expect(seedAck).toEqual({
      ok: true,
      n: 1,
      warning: 'ELEMENT_LIMIT',
    });

    // Сначала дожидаемся seed у владельца, потом собираем события починки.
    const ownerDoc = new Y.Doc();
    Y.applyUpdate(ownerDoc, (await seedReceived).update);
    const ownerElements = ownerDoc.getMap('elements');
    expect(ownerElements.size).toBe(hardLimit);

    const ownerUpdates: DocUpdatePayload[] = [];
    ownerSocket.on(COLLAB_EVENTS.docUpdate, (payload) =>
      ownerUpdates.push(payload),
    );

    // У автора элемент уже применён локально — починка должна прийти и ему.
    const editorDoc = new Y.Doc();
    Y.applyUpdate(editorDoc, seed);
    const editorElements = editorDoc.getMap('elements');
    const editorUpdates: DocUpdatePayload[] = [];
    editorSocket.on(COLLAB_EVENTS.docUpdate, (payload) =>
      editorUpdates.push(payload),
    );

    const extraUpdate = elementsUpdate(['extra']);
    Y.applyUpdate(editorDoc, extraUpdate);
    expect(editorElements.has('extra')).toBe(true);
    await expect(docUpdate(editorSocket, extraUpdate)).resolves.toEqual({
      ok: false,
      n: 3,
      code: 'ELEMENT_LIMIT',
    });

    await waitUntil(() =>
      ownerUpdates.length >= 1 && editorUpdates.length >= 1 ? true : undefined,
    );
    await delay(QUIET_WINDOW_MS);
    expect(ownerUpdates).toHaveLength(1);
    expect(editorUpdates).toHaveLength(1);

    for (const event of ownerUpdates) {
      Y.applyUpdate(ownerDoc, event.update);
      // Исходная правка и починка пришли одной правкой: элемент не мелькал.
      expect(ownerElements.has('extra')).toBe(false);
    }
    expect(ownerElements.size).toBe(hardLimit);
    expect(ownerElements.has('e0')).toBe(true);

    for (const event of editorUpdates) {
      Y.applyUpdate(editorDoc, event.update);
    }
    expect(editorElements.has('extra')).toBe(false);
    expect(editorElements.size).toBe(hardLimit);
    expect(editorElements.has('e0')).toBe(true);

    // Сервер тоже вернулся к лимиту элементов без нового.
    const sync = await syncStep1(ownerSocket, stateVector());
    const serverDoc = hydrate(syncUpdate(sync));
    expect(serverDoc.getMap('elements').size).toBe(hardLimit);
    expect(serverDoc.getMap('elements').has('extra')).toBe(false);

    // Владелец получил исходную правку вместе с починкой, а не одну починку:
    // его state vector совпадает с серверным, недостающих структур нет.
    const stateVectorOf = (doc: Y.Doc) =>
      Y.decodeStateVector(Y.encodeStateVector(doc));
    expect(stateVectorOf(ownerDoc)).toEqual(stateVectorOf(serverDoc));
  });

  it(
    'AC-4.4: при молчаливом обрыве другой участник теряет presence за 30 секунд',
    { timeout: 35_000 },
    async () => {
      const viewer = await createUser('Viewer');
      const { owner, board } = await createBoardWithMembers([
        { userId: viewer.id, role: 'viewer' },
      ]);

      const { snapshots } = await connectWithPresence({
        token: owner.token,
        boardId: board.id,
      });

      const proxy = await createSilentBreakProxy(serverPort);
      try {
        await connect({
          token: viewer.token,
          boardId: board.id,
          endpoint: `http://127.0.0.1:${proxy.port}/collab`,
        });

        await waitUntil(() => snapshotWithUsers(snapshots, 2));
        const snapshotsBeforeBreak = snapshots.length;

        const brokenAt = Date.now();
        proxy.breakConnection();

        const afterBreak = await waitUntil(
          () =>
            snapshots
              .slice(snapshotsBeforeBreak)
              .find(
                (snapshot) =>
                  snapshot.users.length === 1 &&
                  snapshot.users[0].userId === owner.id,
              ),
          30_000,
        );

        expect(Date.now() - brokenAt).toBeLessThanOrEqual(30_000);
        expect(afterBreak.users.map((user) => user.userId)).toEqual([owner.id]);
      } finally {
        await proxy.close();
      }
    },
  );
});
