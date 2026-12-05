import { Test } from '@nestjs/testing';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { AccessTokenService } from './access-token.service.js';
import { PasswordService } from './password.service.js';
import { RefreshSessionService } from './refresh-session.service.js';

describe('AuthService: password', () => {
  const password = 'correct-password';
  const email = 'alice@fanera.local';
  const id = '019ac6a0-75bd-7653-beda-6fb26985a970';
  const users = { findForAuthenticationByEmail: vi.fn() };
  let auth: AuthService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        PasswordService,
        { provide: AccessTokenService, useValue: {} },
        { provide: RefreshSessionService, useValue: {} },
        { provide: UsersService, useValue: users },
      ],
    }).compile();
    auth = moduleRef.get(AuthService);
  });

  it('сохраняет хэш argon2id и принимает исходный пароль', async () => {
    const passwordHash = await auth.hashPassword(password);
    users.findForAuthenticationByEmail.mockResolvedValue({ id, passwordHash });

    expect(passwordHash).toMatch(/^\$argon2id\$/);
    expect(passwordHash).not.toContain(password);
    await expect(auth.verifyPasswordForEmail(email, password)).resolves.toBe(
      id,
    );
    expect(users.findForAuthenticationByEmail).toHaveBeenCalledWith(email);
  });

  it('отвергает неверный пароль', async () => {
    const passwordHash = await auth.hashPassword(password);
    users.findForAuthenticationByEmail.mockResolvedValue({ id, passwordHash });

    await expect(
      auth.verifyPasswordForEmail(email, 'wrong-password'),
    ).resolves.toBeNull();
  });

  it('отвергает вход, если пользователь не найден или пароль отсутствует', async () => {
    const verify = vi.spyOn(PasswordService.prototype, 'verify');
    users.findForAuthenticationByEmail.mockResolvedValueOnce(null);
    await expect(
      auth.verifyPasswordForEmail(email, password),
    ).resolves.toBeNull();
    users.findForAuthenticationByEmail.mockResolvedValueOnce({
      id,
      passwordHash: null,
    });
    await expect(
      auth.verifyPasswordForEmail(email, password),
    ).resolves.toBeNull();
    expect(verify).toHaveBeenCalledTimes(2);
    expect(verify.mock.calls[0]?.[1]).toMatch(/^\$argon2id\$/);
    expect(verify.mock.calls[1]?.[1]).toBe(verify.mock.calls[0]?.[1]);
    verify.mockRestore();
  });
});
