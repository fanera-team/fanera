import { UnauthorizedException } from '@nestjs/common';
import { authUser, createAuthFixture } from './auth.fixture.js';

describe('AuthService: login', () => {
  it('выдаёт токены после одного поиска пользователя и проверки пароля', async () => {
    const { auth, users, passwords } = await createAuthFixture();
    users.findForAuthenticationByEmail.mockResolvedValue({
      user: authUser,
      passwordHash: 'stored-hash',
    });
    passwords.verify.mockResolvedValue(true);

    const result = await auth.login({
      email: authUser.email,
      password: 'password123',
    });
    expect(result.body.user).toEqual({
      id: authUser.id,
      name: authUser.name,
      avatarUrl: null,
    });
    expect(result.refreshToken).toBe('random-refresh-token');
    expect(passwords.verify).toHaveBeenCalledWith('password123', 'stored-hash');
    expect(users.findForAuthenticationByEmail).toHaveBeenCalledOnce();
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('одинаково отвечает 401 для отсутствующего email и неверного пароля', async () => {
    const { auth, users, passwords, refreshSessions } =
      await createAuthFixture();
    users.findForAuthenticationByEmail
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ user: authUser, passwordHash: 'stored-hash' });
    passwords.verify.mockResolvedValue(false);

    await expect(
      auth.login({ email: authUser.email, password: 'password123' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      auth.login({ email: authUser.email, password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshSessions.issue).not.toHaveBeenCalled();
    expect(passwords.verify).toHaveBeenCalledWith(
      'password123',
      expect.stringMatching(/^\$argon2id\$/),
    );
  });

  it('проверяет dummy-хэш, если у пользователя нет пароля', async () => {
    const { auth, users, passwords } = await createAuthFixture();
    users.findForAuthenticationByEmail.mockResolvedValue({
      user: authUser,
      passwordHash: null,
    });
    await expect(
      auth.login({ email: authUser.email, password: 'password123' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(passwords.verify).toHaveBeenCalledWith(
      'password123',
      expect.stringMatching(/^\$argon2id\$/),
    );
  });
});
