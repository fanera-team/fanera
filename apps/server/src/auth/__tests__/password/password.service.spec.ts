import { PasswordService } from '../../password/password.service.js';

describe('PasswordService', () => {
  const service = new PasswordService();
  const password = 'correct-password';

  it('хранит пароль как Argon2id и проверяет исходное значение', async () => {
    const hash = await service.hash(password);

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain(password);
    await expect(service.verify(password, hash)).resolves.toBe(true);
    await expect(service.verify('wrong-password', hash)).resolves.toBe(false);
  });
});
