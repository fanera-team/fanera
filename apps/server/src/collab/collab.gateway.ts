import {
  COLLAB_EVENTS,
  COLLAB_SOCKET_NAMESPACE,
  COLLAB_SOCKET_PATH,
  type ClientToServerEvents,
  type ConnectError,
  type DocUpdateAck,
  docUpdatePayloadSchema,
  type ServerToClientEvents,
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
import { BoardDocumentsService } from './board-documents.service.js';
import {
  CollabConnectError,
  type CollabConnectResult,
  CollabHandshakeService,
} from './collab-handshake.service.js';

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
 * WebSocket-шлюз collab (T2-06): проверка на handshake, загрузка документа,
 * комнаты доски и приём правок Yjs. Права на запись объявляются через `@RequireRole`,
 * а проверяет их `WsBoardRoleInterceptor` и отвечает отказом в ack.
 */
@WebSocketGateway({
  namespace: COLLAB_SOCKET_NAMESPACE,
  path: COLLAB_SOCKET_PATH,
  transports: ['websocket'],
})
export class CollabGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private readonly server!: CollabNamespace;

  private readonly logger = new Logger(CollabGateway.name);

  constructor(
    private readonly handshake: CollabHandshakeService,
    private readonly documents: BoardDocumentsService,
  ) {}

  afterInit(server: CollabNamespace): void {
    server.use((socket, next) => {
      this.admit(socket)
        .then(() => next())
        .catch((error: unknown) => {
          if (!(error instanceof CollabConnectError)) {
            this.logger.error(
              'Handshake failed',
              error instanceof Error ? error.stack : String(error),
            );
          }
          next(toConnectError(error));
        });
    });
  }

  async handleConnection(socket: CollabSocket): Promise<void> {
    const { boardId, userId } = socket.data;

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
  }

  handleDisconnect(socket: CollabSocket): void {
    this.documents.close(socket.data.boardId, socket.id);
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
      this.logger.warn(
        'Failed to handle sync:step1',
        error instanceof Error ? error.stack : String(error),
      );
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
      return this.invalidUpdateAck(boardId);
    }

    try {
      const n = this.documents.applyUpdate(boardId, payload.data.update);
      socket.to(boardRoom(boardId)).emit(COLLAB_EVENTS.docUpdate, payload.data);

      return { ok: true, n };
    } catch (error) {
      this.logger.warn(
        'Failed to handle doc:update',
        error instanceof Error ? error.stack : String(error),
      );
      return this.invalidUpdateAck(boardId);
    }
  }

  /** Проверяем права и грузим документ до connect, чтобы событиям было с чем работать. */
  private async admit(socket: CollabSocket): Promise<void> {
    socket.data = await this.handshake.authenticate(socket.handshake);
    const { boardId } = socket.data;

    if (socket.conn.readyState === 'closed') return;
    // Если клиент уйдёт во время загрузки, handleDisconnect не сработает
    socket.conn.once('close', () => this.documents.close(boardId, socket.id));

    await this.documents.open(boardId, socket.id);
  }

  /** Отказ на `doc:update` всегда несёт актуальный номер «всё, что в памяти». */
  private invalidUpdateAck(boardId: string): DocUpdateAck {
    return {
      ok: false,
      n: this.documents.mark(boardId),
      code: 'INVALID_UPDATE',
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
