import { randomUUID } from 'node:crypto';
import { PresenceService } from '../../presence/presence.service.js';

function participant(userId: string, name = 'User') {
  return {
    userId,
    name,
    avatarUrl: null,
    role: 'editor' as const,
  };
}

describe('PresenceService', () => {
  it('схлопывает вкладки одного пользователя и отдаёт стабильный цвет', () => {
    const service = new PresenceService();
    const boardId = randomUUID();
    const userA = randomUUID();
    const userB = randomUUID();

    service.join(boardId, 'a-1', participant(userA, 'Аня'));
    service.join(boardId, 'b-1', participant(userB, 'Боря'));
    service.join(boardId, 'a-2', participant(userA, 'Аня'));

    const snapshot = service.snapshot(boardId);
    expect(snapshot).toHaveLength(2);
    expect(snapshot.map((user) => user.userId)).toEqual(
      [userA, userB].sort((a, b) => a.localeCompare(b)),
    );
    expect(snapshot.find((user) => user.userId === userA)).toMatchObject({
      name: 'Аня',
      avatarUrl: null,
      role: 'editor',
    });
    expect(snapshot[0].color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(service.userCount(boardId)).toBe(2);

    // Закрытие одной вкладки не убирает пользователя из списка.
    service.leave(boardId, 'a-1');
    expect(service.snapshot(boardId)).toHaveLength(2);
    expect(service.userCount(boardId)).toBe(2);

    service.leave(boardId, 'a-2');
    expect(service.userCount(boardId)).toBe(1);
    expect(service.snapshot(boardId).map((user) => user.userId)).toEqual([
      userB,
    ]);

    service.leave(boardId, 'b-1');
    expect(service.snapshot(boardId)).toEqual([]);
    expect(service.userCount(boardId)).toBe(0);
  });

  it('одинаковый userId всегда получает один и тот же цвет', () => {
    const first = new PresenceService();
    const second = new PresenceService();
    const boardId = randomUUID();
    const userId = randomUUID();

    first.join(boardId, 's-1', participant(userId));
    second.join(boardId, 's-2', participant(userId));

    expect(first.snapshot(boardId)[0].color).toBe(
      second.snapshot(boardId)[0].color,
    );
  });
});
