import type { Role } from '@fanera/contracts';
import { AwarenessBatchService } from '../awareness/awareness-batch.service.js';
import { AwarenessService } from '../awareness/awareness.service.js';
import { CollabGateway } from '../collab.gateway.js';
import type { HandshakeService } from '../handshake.service.js';
import { PresenceService } from '../presence/presence.service.js';
import { RateLimiterService } from '../rate-limiter.service.js';
import { BoardDocumentsService } from '../updates/board-documents.service.js';
import { SyncChunkService } from '../updates/sync-chunk.service.js';

const BOARD_ID = 'board-1';
const USER_ID = 'user-1';

type GatewaySocket = Parameters<CollabGateway['handleConnection']>[0];

type FakeSocketOptions = {
  id: string;
  userId?: string;
  name?: string;
  role?: Role;
  join?: () => Promise<void>;
};

function setup() {
  const presence = new PresenceService();
  const gateway = new CollabGateway(
    {} as unknown as HandshakeService,
    new BoardDocumentsService(),
    presence,
    new AwarenessService(),
    new RateLimiterService(),
    new SyncChunkService(),
    new AwarenessBatchService(),
  );

  const roomEmit = vi.fn();
  const server = { to: vi.fn(() => ({ emit: roomEmit })) };
  Object.assign(gateway, { server });

  return { gateway, presence, server, roomEmit };
}

function createSocket(options: FakeSocketOptions) {
  const emit = vi.fn();
  const join = vi.fn(options.join ?? (() => Promise.resolve()));
  const raw = {
    id: options.id,
    connected: true,
    data: {
      boardId: BOARD_ID,
      userId: options.userId ?? USER_ID,
      role: options.role ?? 'editor',
      name: options.name ?? 'User',
      avatarUrl: null,
    },
    join,
    emit,
  };

  return { socket: raw as unknown as GatewaySocket, raw, emit, join };
}

describe('CollabGateway: presence', () => {
  it('отключившийся во время join сокет не попадает в presence', async () => {
    const { gateway, presence, roomEmit } = setup();
    let finishJoin!: () => void;
    const { socket, raw, emit, join } = createSocket({
      id: 'disconnected-during-join',
      join: () =>
        new Promise<void>((resolve) => {
          finishJoin = resolve;
        }),
    });

    const handling = gateway.handleConnection(socket);
    expect(join).toHaveBeenCalledWith([
      `board:${BOARD_ID}`,
      `user:${USER_ID}`,
      `board:${BOARD_ID}:user:${USER_ID}`,
    ]);

    // Соединение рвётся, пока join ещё не завершился.
    raw.connected = false;
    finishJoin();
    await handling;

    expect(presence.snapshot(BOARD_ID)).toEqual([]);
    expect(roomEmit).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });
});
