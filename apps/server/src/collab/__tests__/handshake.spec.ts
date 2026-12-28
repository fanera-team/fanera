import type { Role } from '@fanera/contracts';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { PermissionService } from '../../access/permission.service.js';
import { AccessTokenService } from '../../auth/tokens/access-token.service.js';
import type { Env } from '../../config/env.schema.js';
import { UsersService } from '../../users/users.service.js';
import {
  type CollabHandshake,
  CollabConnectError,
  HandshakeService,
} from '../handshake.service.js';

const WEB_ORIGIN = 'http://localhost:5173';

describe('HandshakeService', () => {
  const config = { get: vi.fn(() => WEB_ORIGIN) };
  const tokens = { verify: vi.fn<(token: string) => Promise<string | null>>() };
  const permissions = {
    getRole: vi.fn<(userId: string, boardId: string) => Promise<Role | null>>(),
  };
  const users = {
    findById: vi.fn<
      (userId: string) => Promise<{
        id: string;
        email: string;
        name: string;
        avatarUrl: string | null;
      } | null>
    >(),
  };
  let handshake: HandshakeService;

  beforeEach(async () => {
    vi.resetAllMocks();
    config.get.mockReturnValue(WEB_ORIGIN);
    users.findById.mockResolvedValue({
      id: 'user',
      email: 'user@example.com',
      name: 'Иван',
      avatarUrl: null,
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        HandshakeService,
        { provide: ConfigService<Env, true>, useValue: config },
        { provide: AccessTokenService, useValue: tokens },
        { provide: PermissionService, useValue: permissions },
        { provide: UsersService, useValue: users },
      ],
    }).compile();
    handshake = moduleRef.get(HandshakeService);
  });

  function request(overrides: Partial<CollabHandshake> = {}): CollabHandshake {
    return {
      auth: { token: 'token' },
      query: { boardId: randomUUID() },
      headers: { origin: WEB_ORIGIN },
      ...overrides,
    };
  }

  async function expectCode(
    input: CollabHandshake,
    code: string,
  ): Promise<void> {
    await expect(handshake.authenticate(input)).rejects.toMatchObject({
      code,
    });
  }

  it('пускает участника и возвращает id, доску и роль', async () => {
    const userId = randomUUID();
    const boardId = randomUUID();
    tokens.verify.mockResolvedValue(userId);
    permissions.getRole.mockResolvedValue('editor');

    await expect(
      handshake.authenticate(request({ query: { boardId } })),
    ).resolves.toEqual({
      userId,
      boardId,
      role: 'editor',
      name: 'Иван',
      avatarUrl: null,
    });
    expect(tokens.verify).toHaveBeenCalledWith('token');
    expect(permissions.getRole).toHaveBeenCalledWith(userId, boardId);
    expect(users.findById).toHaveBeenCalledWith(userId);
  });

  it('приводит boardId к каноническому виду, чтобы комната и Y.Doc были общими', async () => {
    const userId = randomUUID();
    const boardId = randomUUID();
    tokens.verify.mockResolvedValue(userId);
    permissions.getRole.mockResolvedValue('editor');

    await expect(
      handshake.authenticate(
        request({ query: { boardId: boardId.toUpperCase() } }),
      ),
    ).resolves.toEqual({
      userId,
      boardId,
      role: 'editor',
      name: 'Иван',
      avatarUrl: null,
    });
    expect(permissions.getRole).toHaveBeenCalledWith(userId, boardId);
  });

  it('отклоняет чужой Origin до проверки токена', async () => {
    await expectCode(
      request({ headers: { origin: 'https://evil.example' } }),
      'FORBIDDEN',
    );

    await expectCode(request({ headers: {} }), 'FORBIDDEN');
    expect(tokens.verify).not.toHaveBeenCalled();
  });

  it('без токена или с непроверенным токеном отвечает UNAUTHORIZED', async () => {
    await expectCode(request({ auth: {} }), 'UNAUTHORIZED');

    await expectCode(request({ auth: { token: 42 } }), 'UNAUTHORIZED');

    tokens.verify.mockResolvedValue(null);
    await expectCode(request(), 'UNAUTHORIZED');
    expect(permissions.getRole).not.toHaveBeenCalled();
  });

  it('без корректного boardId отвечает INVALID_REQUEST', async () => {
    tokens.verify.mockResolvedValue(randomUUID());

    await expectCode(request({ query: {} }), 'INVALID_REQUEST');
    await expectCode(
      request({ query: { boardId: 'not-a-uuid' } }),
      'INVALID_REQUEST',
    );
    expect(permissions.getRole).not.toHaveBeenCalled();
  });

  it('не участнику доски отвечает NOT_FOUND, а не FORBIDDEN', async () => {
    tokens.verify.mockResolvedValue(randomUUID());
    permissions.getRole.mockResolvedValue(null);

    await expectCode(request(), 'NOT_FOUND');
  });

  it('в ошибке наружу уходит только код', async () => {
    const error = await handshake
      .authenticate(request({ headers: {} }))
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(CollabConnectError);
    expect((error as Error).message).toBe('FORBIDDEN');
  });
});
