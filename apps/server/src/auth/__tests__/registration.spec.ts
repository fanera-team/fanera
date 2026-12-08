import { ConflictException } from '@nestjs/common';
import { authUser, createAuthFixture } from './auth.fixture.js';

describe('AuthService: registration', () => {
  it('создаёт пользователя и refresh-сессию в одной транзакции', async () => {
    const { auth, users, passwords, refreshSessions, prisma } =
      await createAuthFixture();
    passwords.hash.mockResolvedValue('argon2id-hash');
    users.create.mockResolvedValue(authUser);

    await expect(
      auth.register({
        email: authUser.email,
        name: authUser.name,
        password: 'password123',
      }),
    ).resolves.toEqual({
      body: {
        accessToken: 'signed-access-token',
        expiresIn: 900,
        user: { id: authUser.id, name: authUser.name, avatarUrl: null },
      },
      refreshToken: 'random-refresh-token',
    });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    const tx = users.create.mock.calls[0]?.[1];
    expect(tx).toBeDefined();
    expect(users.create).toHaveBeenCalledWith(
      {
        email: authUser.email,
        name: authUser.name,
        passwordHash: 'argon2id-hash',
      },
      tx,
    );
    expect(refreshSessions.issue).toHaveBeenCalledWith(authUser.id, tx);
  });

  it('передаёт конфликт email от UsersService и не создаёт сессию', async () => {
    const { auth, users, passwords, refreshSessions } =
      await createAuthFixture();
    passwords.hash.mockResolvedValue('argon2id-hash');
    users.create.mockRejectedValue(new ConflictException());

    await expect(
      auth.register({
        email: authUser.email,
        name: authUser.name,
        password: 'password123',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(refreshSessions.issue).not.toHaveBeenCalled();
  });
});
