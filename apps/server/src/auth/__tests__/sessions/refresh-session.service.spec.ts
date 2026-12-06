import { RefreshSessionRepository } from '../../sessions/refresh-session.repository.js';
import { RefreshSessionService } from '../../sessions/refresh-session.service.js';

describe('RefreshSessionService', () => {
  const userId = '019ac6a0-75bd-7653-beda-6fb26985a970';
  const records = new Map<
    string,
    { userId: string; expiresAt: Date; revokedAt: Date | null }
  >();
  const key = (hash: Uint8Array) => Buffer.from(hash).toString('hex');
  const repository = {
    create: vi.fn(
      (
        _tx: unknown,
        data: { userId: string; tokenHash: Uint8Array; expiresAt: Date },
      ) => {
        records.set(key(data.tokenHash), {
          userId: data.userId,
          expiresAt: data.expiresAt,
          revokedAt: null,
        });
      },
    ),
    findByHash: vi.fn((hash: Uint8Array) => records.get(key(hash)) ?? null),
    revokeByHash: vi.fn((hash: Uint8Array) => {
      const record = records.get(key(hash));
      if (record) record.revokedAt = new Date();
    }),
  };
  const service = new RefreshSessionService(
    repository as unknown as RefreshSessionRepository,
  );

  beforeEach(() => {
    records.clear();
    vi.clearAllMocks();
  });

  it('создаёт разные случайные токены, сохраняя только их хэши', async () => {
    const first = await service.issue(userId);
    const second = await service.issue(userId);

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).not.toBe(first);
    expect(repository.create).toHaveBeenCalledTimes(2);
    const saved = repository.create.mock.calls[0]?.[1];
    expect(saved?.tokenHash).toHaveLength(32);
    expect(JSON.stringify(saved)).not.toContain(first);
    expect(saved?.expiresAt.getTime()).toBeGreaterThan(Date.now());
    await expect(service.findUserId(first)).resolves.toBe(userId);
  });

  it('отвергает отсутствующую и истёкшую сессию', async () => {
    await expect(service.findUserId('A'.repeat(43))).resolves.toBeNull();
    expect(repository.findByHash).toHaveBeenCalledOnce();
    const token = await service.issue(userId);
    await expect(service.findUserId('x')).resolves.toBeNull();
    const saved = repository.create.mock.calls[0]?.[1];
    if (!saved) throw new Error('test session was not saved');
    const record = records.get(key(saved.tokenHash));
    if (!record) throw new Error('test session was not found');
    record.expiresAt = new Date(0);

    await expect(service.findUserId(token)).resolves.toBeNull();
  });

  it('отзывает текущую сессию и повторный отзыв не возвращает доступ', async () => {
    const token = await service.issue(userId);
    await service.revoke(token);
    await service.revoke(token);

    await expect(service.findUserId(token)).resolves.toBeNull();
    expect(repository.revokeByHash).toHaveBeenCalledTimes(2);
  });
});
