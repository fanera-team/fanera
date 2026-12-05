import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';
import { AccessTokenService } from './access-token.service.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { RefreshSessionService } from './refresh-session.service.js';

describe('AuthService: register and login', () => {
  const user = {
    id: '019ac6a0-75bd-7653-beda-6fb26985a970',
    email: 'alice@fanera.local',
    name: 'Alice',
    avatarUrl: null,
  };
  const users = {
    create: vi.fn(),
    findForAuthenticationByEmail: vi.fn(),
    findById: vi.fn(),
  };
  const passwords = { hash: vi.fn(), verify: vi.fn() };
  const accessTokens = { issue: vi.fn(), expiresIn: 900 };
  const refreshSessions = {
    issue: vi.fn(),
    findUserId: vi.fn(),
    revoke: vi.fn(),
  };
  let auth: AuthService;

  beforeEach(async () => {
    vi.resetAllMocks();
    accessTokens.issue.mockResolvedValue('signed-access-token');
    refreshSessions.issue.mockResolvedValue('random-refresh-token');
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: PasswordService, useValue: passwords },
        { provide: AccessTokenService, useValue: accessTokens },
        { provide: RefreshSessionService, useValue: refreshSessions },
      ],
    }).compile();
    auth = moduleRef.get(AuthService);
  });

  it('регистрирует с хэшем пароля и выдаёт токены без email и хэша в публичном user', async () => {
    passwords.hash.mockResolvedValue('argon2id-hash');
    users.create.mockResolvedValue(user);

    await expect(
      auth.register({
        email: user.email,
        name: user.name,
        password: 'password123',
      }),
    ).resolves.toEqual({
      body: {
        accessToken: 'signed-access-token',
        expiresIn: 900,
        user: { id: user.id, name: user.name, avatarUrl: null },
      },
      refreshToken: 'random-refresh-token',
    });
    expect(users.create).toHaveBeenCalledWith({
      email: user.email,
      name: user.name,
      passwordHash: 'argon2id-hash',
    });
    expect(refreshSessions.issue).toHaveBeenCalledWith(user.id);
  });

  it('превращает уникальный конфликт email в 409', async () => {
    passwords.hash.mockResolvedValue('argon2id-hash');
    users.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique constraint', {
        code: 'P2002',
        clientVersion: '7.10.1',
      }),
    );

    await expect(
      auth.register({
        email: user.email,
        name: user.name,
        password: 'password123',
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(refreshSessions.issue).not.toHaveBeenCalled();
  });

  it('выдаёт токены после проверки правильного пароля', async () => {
    users.findForAuthenticationByEmail.mockResolvedValue({
      id: user.id,
      passwordHash: 'stored-hash',
    });
    passwords.verify.mockResolvedValue(true);
    users.findById.mockResolvedValue(user);

    const result = await auth.login({
      email: user.email,
      password: 'password123',
    });
    expect(result.body.user.id).toBe(user.id);
    expect(result.refreshToken).toBe('random-refresh-token');
    expect(passwords.verify).toHaveBeenCalledWith('password123', 'stored-hash');
  });

  it('одинаково отвечает 401 для отсутствующего email и неверного пароля', async () => {
    users.findForAuthenticationByEmail.mockResolvedValueOnce(null);
    const noUser = auth.login({ email: user.email, password: 'password123' });
    users.findForAuthenticationByEmail.mockResolvedValueOnce({
      id: user.id,
      passwordHash: 'stored-hash',
    });
    passwords.verify.mockResolvedValue(false);
    const wrongPassword = auth.login({ email: user.email, password: 'wrong' });

    await expect(noUser).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(wrongPassword).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshSessions.issue).not.toHaveBeenCalled();
  });

  it('обновляет только access-токен по действующей refresh-сессии', async () => {
    refreshSessions.findUserId.mockResolvedValue(user.id);
    users.findById.mockResolvedValue(user);

    const response = await auth.refresh('existing-refresh-token');

    expect(response.accessToken).toBe('signed-access-token');
    expect(refreshSessions.issue).not.toHaveBeenCalled();
    expect(refreshSessions.findUserId).toHaveBeenCalledWith(
      'existing-refresh-token',
    );
  });

  it('отвергает отсутствующую refresh-сессию и отзывает текущую при выходе', async () => {
    refreshSessions.findUserId.mockResolvedValue(null);
    await expect(auth.refresh('missing-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    await auth.logout('current-token');
    expect(refreshSessions.revoke).toHaveBeenCalledWith('current-token');
  });
});
