import {
  COLLAB_EVENTS,
  type ClientToServerEvents,
  type DocUpdateAck,
  type DocUpdatePayload,
  type Role,
  type ServerToClientEvents,
  type SyncStep1Ack,
} from '@fanera/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import * as Y from 'yjs';
import { CollabAppModule } from '../src/app/collab.module.js';
import { BoardDocumentsService } from '../src/collab/board-documents.service.js';
import { CollabGateway } from '../src/collab/collab.gateway.js';
import { CollabRepository } from '../src/collab/collab.repository.js';
import { DocumentLoader } from '../src/collab/document-loader.service.js';
import { AccessTokenService } from '../src/auth/tokens/access-token.service.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';

// Настоящий Postgres и настоящий socket.io: проверяем AC-9.2 и протокол
// шлюза на живом соединении, а не через моки.
const EMAIL_DOMAIN = '@collab.e2e.test';
const WEB_ORIGIN = 'http://localhost:5173';
const redis = { ping: vi.fn<() => Promise<void>>() };

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type ConnectFailure = { message: string; data?: unknown };

/// Мини-тип серверного namespace: в тесте нужны только комнаты.
type NamespaceRooms = { adapter: { rooms: Map<string, Set<string>> } };

describe('Collab-шлюз (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessTokens: AccessTokenService;
  let url: string;

  beforeAll(async () => {
    redis.ping.mockResolvedValue(undefined);

    await startApp();
  });

  async function startApp(): Promise<void> {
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
  }

  afterEach(async () => {
    // Порядок важен из-за FK: ссылки → участники доски → доски → воркспейсы → пользователи.
    const user = { email: { endsWith: EMAIL_DOMAIN } };

    // collab не связана с core внешними ключами: журнал чистим отдельно.
    const boards = await prisma.board.findMany({
      where: { owner: user },
      select: { id: true },
    });
    await prisma.boardUpdate.deleteMany({
      where: { boardId: { in: boards.map(({ id }) => id) } },
    });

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

  afterAll(async () => app.close());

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

  function connect(options: {
    token?: string;
    boardId?: string;
    origin?: string;
  }): Promise<ClientSocket> {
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

  async function connectExpectError(options: {
    token?: string;
    boardId?: string;
    origin?: string;
  }): Promise<ConnectFailure> {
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

  /** Подписывается до действия и проверяет, что событие не пришло. */
  async function expectNoDocUpdate(
    socket: ClientSocket,
    action: () => Promise<unknown>,
  ): Promise<void> {
    const received = vi.fn();
    socket.on(COLLAB_EVENTS.docUpdate, received);
    try {
      await action();
      await new Promise((resolve) => setTimeout(resolve, 150));
    } finally {
      socket.off(COLLAB_EVENTS.docUpdate, received);
    }

    expect(received).not.toHaveBeenCalled();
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
    const ownerSocket = await connect({
      token: owner.token,
      boardId: board.id,
    });
    const viewerSocket = await connect({
      token: viewer.token,
      boardId: board.id,
    });

    await expectNoDocUpdate(ownerSocket, async () => {
      await expect(
        docUpdate(viewerSocket, stickerUpdate('viewer')),
      ).resolves.toEqual({ ok: false, code: 'FORBIDDEN' });
    });

    // Документ на сервере пуст: правка viewer'а не применилась.
    const sync = await syncStep1(ownerSocket, stateVector());
    expect(sync).toMatchObject({ n: 0 });
    const serverDoc = new Y.Doc();
    Y.applyUpdate(serverDoc, (sync as { update: Uint8Array }).update);
    expect(serverDoc.getMap('board').size).toBe(0);
  });

  it('editor применяет правку, рассылает её в комнату доски и выдаёт номер', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { owner, board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const ownerSocket = await connect({
      token: owner.token,
      boardId: board.id,
    });
    const editorSocket = await connect({
      token: editor.token,
      boardId: board.id,
    });
    const viewerSocket = await connect({
      token: viewer.token,
      boardId: board.id,
    });

    const sent = stickerUpdate('editor');
    const toViewer = nextDocUpdate(viewerSocket);
    const toOwner = nextDocUpdate(ownerSocket);
    // Отправителю приходит ack, а не событие о собственной правке.
    await expectNoDocUpdate(editorSocket, async () => {
      await expect(docUpdate(editorSocket, sent)).resolves.toEqual({
        ok: true,
        n: 1,
      });
    });

    // Все в комнате доски, кроме отправителя, получили ту же правку.
    const [viewerUpdate, ownerUpdate] = await Promise.all([toViewer, toOwner]);
    for (const broadcast of [viewerUpdate, ownerUpdate]) {
      const clientDoc = new Y.Doc();
      Y.applyUpdate(clientDoc, broadcast.update);
      expect(clientDoc.getMap('board').get('sticker')).toBe('editor');
    }
  });

  it('boardId в другом регистре попадает в ту же комнату и тот же документ', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const editorSocket = await connect({
      token: editor.token,
      boardId: board.id,
    });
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
    const clientDoc = new Y.Doc();
    Y.applyUpdate(clientDoc, broadcast.update);
    expect(clientDoc.getMap('board').get('sticker')).toBe('case');
  });

  it('sync:step1 доступен viewer и возвращает содержимое вместе с номером', async () => {
    const editor = await createUser('Editor');
    const viewer = await createUser('Viewer');
    const { board } = await createBoardWithMembers([
      { userId: editor.id, role: 'editor' },
      { userId: viewer.id, role: 'viewer' },
    ]);
    const editorSocket = await connect({
      token: editor.token,
      boardId: board.id,
    });
    const viewerSocket = await connect({
      token: viewer.token,
      boardId: board.id,
    });

    await docUpdate(editorSocket, stickerUpdate('sync'));

    const sync = await syncStep1(viewerSocket, stateVector());
    expect(sync).toMatchObject({ n: 1 });
    const clientDoc = new Y.Doc();
    Y.applyUpdate(clientDoc, (sync as { update: Uint8Array }).update);
    expect(clientDoc.getMap('board').get('sticker')).toBe('sync');

    // Неизменившийся state vector: сервер отдаёт пустой дифф.
    const serverState = Y.encodeStateVector(clientDoc);
    const empty = await syncStep1(viewerSocket, serverState);
    expect((empty as { update: Uint8Array }).update.byteLength).toBeLessThan(4);
  });

  it('битый state vector и payload без update не рвут соединение', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const socket = await connect({ token: owner.token, boardId: board.id });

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
    const serverDoc = new Y.Doc();
    Y.applyUpdate(serverDoc, (after as { update: Uint8Array }).update);
    expect(serverDoc.getMap('board').size).toBe(0);
  });

  /** Правка в журнале: в приложении её туда запишет буфер из #71. */
  async function saveUpdate(boardId: string, update: Uint8Array) {
    await app
      .get(CollabRepository)
      .insertUpdates(
        boardId,
        update,
        'instance-1',
        createHash('sha256').update(update).digest(),
      );
  }

  async function readSticker(socket: ClientSocket): Promise<unknown> {
    const sync = await syncStep1(socket, stateVector());
    const doc = new Y.Doc();
    Y.applyUpdate(doc, (sync as { update: Uint8Array }).update);
    return doc.getMap('board').get('sticker');
  }

  it('AC-8.1: правка на месте, если закрыть доску и открыть её снова', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const options = { token: owner.token, boardId: board.id };

    const first = await connect(options);
    await docUpdate(first, stickerUpdate('saved'));
    first.close();

    const second = await connect(options);
    await expect(readSticker(second)).resolves.toBe('saved');
  });

  it('AC-8.2: после перезапуска сервера доска собирается из БД', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const options = { token: owner.token, boardId: board.id };
    await saveUpdate(board.id, stickerUpdate('persisted'));

    const before = await connect(options);
    await expect(readSticker(before)).resolves.toBe('persisted');
    before.close();

    await app.close();
    await startApp();

    const after = await connect(options);
    await expect(readSticker(after)).resolves.toBe('persisted');
  });

  it('выгружает документ, когда доску закрыл последний участник', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const options = { token: owner.token, boardId: board.id };
    const documents = app.get(BoardDocumentsService);

    const first = await connect(options);
    const second = await connect(options);

    first.close();
    // Второй сокет ещё на доске: документ должен отвечать.
    await expect(syncStep1(second, stateVector())).resolves.toMatchObject({
      n: 0,
    });

    second.close();
    await vi.waitFor(() =>
      expect(() => documents.mark(board.id)).toThrow('is not open'),
    );
  });

  it('не держит документ, если клиент ушёл во время загрузки', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const documents = app.get(BoardDocumentsService);
    const loader = app.get(DocumentLoader);

    let finishLoading: (doc: Y.Doc) => void = () => undefined;
    const load = vi.spyOn(loader, 'load').mockReturnValueOnce(
      new Promise((resolve) => {
        finishLoading = resolve;
      }),
    );
    const close = vi.spyOn(documents, 'close');

    try {
      const socket: ClientSocket = io(url, {
        path: '/collab/socket.io',
        transports: ['websocket'],
        auth: { token: owner.token },
        query: { boardId: board.id },
        extraHeaders: { origin: WEB_ORIGIN },
      });
      sockets.push(socket);
      await vi.waitFor(() => expect(load).toHaveBeenCalled());

      socket.close();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      finishLoading(new Y.Doc());
      await new Promise((resolve) => setImmediate(resolve));

      expect(() => documents.mark(board.id)).toThrow('is not open');
    } finally {
      load.mockRestore();
      close.mockRestore();
    }
  });

  it('сбой загрузки — отказ подключения без подробностей, следующая попытка проходит', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    const options = { token: owner.token, boardId: board.id };
    const load = vi
      .spyOn(app.get(DocumentLoader), 'load')
      .mockRejectedValueOnce(new Error('secret db details'));

    try {
      await expect(connectExpectError(options)).resolves.toEqual({
        message: 'INTERNAL',
        data: undefined,
      });
    } finally {
      load.mockRestore();
    }

    const socket = await connect(options);
    await expect(syncStep1(socket, stateVector())).resolves.toMatchObject({
      n: 0,
    });
  });

  it('подключает сокет в комнаты board, user и board:user', async () => {
    const { owner, board } = await createBoardWithMembers([]);
    await connect({ token: owner.token, boardId: board.id });

    const gateway = app.get(CollabGateway);
    const namespace = (gateway as unknown as { server: NamespaceRooms }).server;
    const rooms = namespace.adapter.rooms;

    expect(rooms.has(`board:${board.id}`)).toBe(true);
    expect(rooms.has(`user:${owner.id}`)).toBe(true);
    expect(rooms.has(`board:${board.id}:user:${owner.id}`)).toBe(true);
  });
});
