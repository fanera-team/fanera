import {
  COLLAB_EVENTS,
  COLLAB_SOCKET_NAMESPACE,
  COLLAB_SOCKET_PATH,
  type AwarenessUpdateEvent,
  type AwarenessUpdateItem,
  awarenessUpdatePayloadSchema,
  type ClientToServerEvents,
  type ConnectError,
  type DocUpdateAck,
  type DocUpdateFailure,
  docUpdatePayloadSchema,
  type PresenceSnapshot,
  type ServerToClientEvents,
  type SyncChunkAck,
  syncChunkPayloadSchema,
  type SyncStep1Ack,
  syncStep1PayloadSchema,
} from '@fanera/contracts';
import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type {
  DefaultEventsMap,
  ExtendedError,
  Namespace,
  Socket,
} from 'socket.io';
import { RequireRole } from '../access/require-role.decorator.js';
import { AwarenessBatchService } from './awareness/awareness-batch.service.js';
import { BoardDocumentsService } from './updates/board-documents.service.js';
import { AwarenessService } from './awareness/awareness.service.js';
import {
  CollabConnectError,
  type CollabConnectResult,
  HandshakeService,
} from './handshake.service.js';
import { COLLAB_LIMITS } from './collab-limits.js';
import { PresenceService } from './presence/presence.service.js';
import { RateLimiterService } from './rate-limiter.service.js';
import { SyncChunkService } from './updates/sync-chunk.service.js';

/** Что шлюз кладёт в socket.data после проверки handshake. */
type CollabSocketData = CollabConnectResult;

type CollabNamespace = Namespace<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  CollabSocketData
>;

type CollabSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  CollabSocketData
>;

const boardRoom = (boardId: string) => `board:${boardId}`;
const userRoom = (userId: string) => `user:${userId}`;
const boardUserRoom = (boardId: string, userId: string) =>
  `board:${boardId}:user:${userId}`;

/**
 * WebSocket-шлюз collab (T2-06): проверка на handshake, комнаты доски,
 * приём правок Yjs, лимиты событий, presence и awareness (T2-11).
 * Права на запись объявляются через `@RequireRole`, а проверяет их
 * `WsBoardRoleInterceptor` и отвечает отказом в ack.
 */
@WebSocketGateway({
  namespace: COLLAB_SOCKET_NAMESPACE,
  path: COLLAB_SOCKET_PATH,
  transports: ['websocket'],
  maxHttpBufferSize: COLLAB_LIMITS.socket.maxBytes,
  pingInterval: COLLAB_LIMITS.socket.pingIntervalMs,
  pingTimeout: COLLAB_LIMITS.socket.pingTimeoutMs,
})
export class CollabGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private readonly server!: CollabNamespace;

  private readonly logger = new Logger(CollabGateway.name);

  constructor(
    private readonly handshake: HandshakeService,
    private readonly documents: BoardDocumentsService,
    private readonly presence: PresenceService,
    private readonly awareness: AwarenessService,
    private readonly rateLimiter: RateLimiterService,
    private readonly chunks: SyncChunkService,
    private readonly awarenessBatch: AwarenessBatchService,
  ) {}

  afterInit(server: CollabNamespace): void {
    server.use((socket, next) => {
      this.handshake
        .authenticate(socket.handshake)
        .then((result) => {
          socket.data = result;
          next();
        })
        .catch((error: unknown) => {
          if (!(error instanceof CollabConnectError)) {
            this.logger.error('Handshake failed', error);
          }
          next(toConnectError(error));
        });
    });
  }

  async handleConnection(socket: CollabSocket): Promise<void> {
    const { boardId, userId, name, avatarUrl, role } = socket.data;

    // Комнаты и их назначение: docs/system-design/api/websocket.md §1.
    // Точечные действия над пользователем — там же, §4.4.
    await socket.join([
      // события доски
      boardRoom(boardId),
      // персональные события во всех вкладках пользователя
      userRoom(userId),
      // точечное действие на одной доске
      boardUserRoom(boardId, userId),
    ]);

    // С асинхронным адаптером (Redis) disconnect может прийти во время await:
    // handleDisconnect уже отработает, поэтому призрака в presence не добавляем.
    if (!socket.connected) return;

    this.presence.join(boardId, socket.id, {
      userId,
      name,
      avatarUrl,
      role,
    });
    this.emitPresenceSnapshot(boardId);

    const awarenessStates = this.awareness.statesForBoard(boardId);
    if (awarenessStates.length > 0) {
      socket.emit(
        COLLAB_EVENTS.awarenessUpdate,
        awarenessStates.length === 1 ? awarenessStates[0] : awarenessStates,
      );
    }
  }

  handleDisconnect(socket: CollabSocket): void {
    const { boardId } = socket.data;

    this.rateLimiter.remove(socket.id);
    this.chunks.drop(socket.id);

    this.presence.leave(boardId, socket.id);
    this.emitPresenceSnapshot(boardId);

    const removal = this.awareness.removeSocket(socket.id);
    if (removal) {
      this.broadcastAwareness(removal.boardId, removal.item);
    }
  }

  @SubscribeMessage(COLLAB_EVENTS.syncStep1)
  onSyncStep1(
    @ConnectedSocket() socket: CollabSocket,
    @MessageBody() body: unknown,
  ): SyncStep1Ack {
    const payload = syncStep1PayloadSchema.safeParse(body);
    if (!payload.success) return { ok: false, code: 'INVALID_UPDATE' };

    try {
      return this.documents.syncStep1(
        socket.data.boardId,
        payload.data.stateVector,
      );
    } catch (error) {
      this.logger.warn('Failed to handle sync:step1', error);
      // Соединение не рвём: просим клиента прислать полный sync заново.
      return { ok: false, code: 'INVALID_UPDATE' };
    }
  }

  @SubscribeMessage(COLLAB_EVENTS.docUpdate)
  @RequireRole({ board: 'editor' })
  onDocUpdate(
    @ConnectedSocket() socket: CollabSocket,
    @MessageBody() body: unknown,
  ): DocUpdateAck {
    const { boardId } = socket.data;

    const payload = docUpdatePayloadSchema.safeParse(body);
    if (!payload.success) {
      return this.docUpdateFailure(boardId, 'INVALID_UPDATE');
    }

    if (payload.data.update.byteLength > COLLAB_LIMITS.docUpdate.maxBytes) {
      return this.docUpdateFailure(boardId, 'TOO_LARGE');
    }

    if (!this.rateLimiter.takeDocUpdate(socket.id)) {
      return this.docUpdateFailure(boardId, 'RATE_LIMITED');
    }

    return this.applyClientUpdate(socket, payload.data.update);
  }

  @SubscribeMessage(COLLAB_EVENTS.syncChunk)
  @RequireRole({ board: 'editor' })
  onSyncChunk(
    @ConnectedSocket() socket: CollabSocket,
    @MessageBody() body: unknown,
  ): SyncChunkAck {
    const payload = syncChunkPayloadSchema.safeParse(body);
    if (!payload.success) {
      this.chunks.drop(socket.id);
      return { ok: false, code: 'INVALID_UPDATE' };
    }

    const { boardId } = socket.data;
    const isLastChunk = payload.data.index === payload.data.total - 1;

    // Токен списывается на каждый кусок, иначе поток мелких/пустых кусков
    // обходит rate limit. Последний кусок отвечает как doc:update — с `n`.
    if (!this.rateLimiter.takeDocUpdate(socket.id)) {
      return isLastChunk
        ? this.docUpdateFailure(boardId, 'RATE_LIMITED')
        : { ok: false, code: 'RATE_LIMITED' };
    }

    const result = this.chunks.accept(socket.id, payload.data);
    if (result.kind === 'chunk') {
      return { ok: true, next: result.next };
    }
    if (result.kind === 'error') {
      return { ok: false, code: result.code };
    }

    return this.applyClientUpdate(socket, result.update);
  }

  @SubscribeMessage(COLLAB_EVENTS.awarenessUpdate)
  onAwarenessUpdate(
    @ConnectedSocket() socket: CollabSocket,
    @MessageBody() body: unknown,
  ): void {
    if (!this.rateLimiter.takeAwarenessUpdate(socket.id)) return;

    const payload = awarenessUpdatePayloadSchema.safeParse(body);
    if (
      !payload.success ||
      payload.data.update.byteLength > COLLAB_LIMITS.awareness.maxBytes
    ) {
      return;
    }

    const { boardId, userId } = socket.data;
    const relay = this.awareness.acceptUpdate(
      socket.id,
      boardId,
      userId,
      payload.data.update,
    );
    if (!relay) return;

    this.broadcastAwareness(boardId, relay.item, socket.id);
  }

  /**
   * Общий путь правки от клиента (`doc:update` и собранный `sync:chunk`):
   * применить с проверкой лимита элементов и разослать правку (и починку).
   */
  private applyClientUpdate(
    socket: CollabSocket,
    update: Uint8Array,
  ): DocUpdateAck {
    const { boardId } = socket.data;

    try {
      const result = this.documents.applyClientUpdate(boardId, update);

      if (result.kind === 'element_limit') {
        // Исходная правка и починка уходят одной правкой всей комнате, включая
        // автора: запрещённый элемент не появляется у других даже на время.
        this.server.to(boardRoom(boardId)).emit(COLLAB_EVENTS.docUpdate, {
          update: result.broadcastUpdate,
        });

        return this.docUpdateFailure(boardId, 'ELEMENT_LIMIT');
      }

      socket.to(boardRoom(boardId)).emit(COLLAB_EVENTS.docUpdate, { update });

      if (result.warning) {
        return { ok: true, n: result.n, warning: result.warning };
      }

      return { ok: true, n: result.n };
    } catch (error) {
      this.logger.warn('Failed to handle doc update', error);
      return this.docUpdateFailure(boardId, 'INVALID_UPDATE');
    }
  }

  private emitPresenceSnapshot(boardId: string): void {
    const snapshot: PresenceSnapshot = {
      users: this.presence.snapshot(boardId),
    };
    this.server
      .to(boardRoom(boardId))
      .emit(COLLAB_EVENTS.presenceSnapshot, snapshot);
  }

  /**
   * Рассылает awareness в комнату. Для больших комнат копит пачки раз в 50 мс
   * по доске; пачка уходит всей комнате, включая автора — получатель
   * отбрасывает обновления со своим userId. `excludedSocketId` исключает
   * отправителя в небольшой комнате.
   */
  private broadcastAwareness(
    boardId: string,
    item: AwarenessUpdateItem,
    excludedSocketId?: string,
  ): void {
    const batched = this.awarenessBatch.enqueue(
      boardId,
      this.presence.userCount(boardId),
      item,
      (items) => this.emitAwareness(boardId, items),
    );
    if (batched) return;

    this.emitAwareness(boardId, item, excludedSocketId);
  }

  private emitAwareness(
    boardId: string,
    payload: AwarenessUpdateEvent,
    excludedSocketId?: string,
  ): void {
    const target = this.server.to(boardRoom(boardId));
    const emitter = excludedSocketId ? target.except(excludedSocketId) : target;
    emitter.emit(COLLAB_EVENTS.awarenessUpdate, payload);
  }

  /** Отказ на правку всегда несёт актуальный номер «всё, что в памяти». */
  private docUpdateFailure(
    boardId: string,
    code: DocUpdateFailure['code'],
  ): DocUpdateFailure {
    return {
      ok: false,
      n: this.documents.mark(boardId),
      code,
    };
  }
}

/** Отказ handshake → ошибка socket.io, клиент увидит её как `connect_error`. */
function toConnectError(error: unknown): ExtendedError {
  if (error instanceof CollabConnectError) {
    const connectError: ConnectError = { code: error.code };
    return Object.assign(new Error(error.code), { data: connectError });
  }

  // Неожиданную ошибку клиенту не раскрываем: причина уже ушла в лог.
  return new Error('INTERNAL');
}
