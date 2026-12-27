import { randomUUID } from 'node:crypto';
import {
  awarenessUpdate,
  decodeAwareness,
} from '../../../../test/fixtures/awareness.fixture.js';
import { AwarenessService } from '../../awareness/awareness.service.js';

describe('AwarenessService', () => {
  const boardId = randomUUID();
  const userId = randomUUID();
  const otherUserId = randomUUID();

  it('привязывает clientID к сокету и пересылает update с userId', () => {
    const service = new AwarenessService();
    const update = awarenessUpdate([[42, 1, { cursor: { x: 1, y: 2 } }]]);

    const relay = service.acceptUpdate('s-1', boardId, userId, update);

    expect(relay).toEqual({ boardId, item: { update, userId } });
    expect(service.statesForBoard(boardId)).toEqual([{ userId, update }]);
  });

  it('отбрасывает чужой clientID, несколько clientID и занятый clientID', () => {
    const service = new AwarenessService();

    expect(
      service.acceptUpdate(
        's-1',
        boardId,
        userId,
        awarenessUpdate([
          [1, 1, {}],
          [2, 1, {}],
        ]),
      ),
    ).toBeNull();

    // Первый update привязал clientID 1 к s-1.
    service.acceptUpdate('s-1', boardId, userId, awarenessUpdate([[1, 1, {}]]));

    expect(
      service.acceptUpdate(
        's-1',
        boardId,
        userId,
        awarenessUpdate([[2, 1, {}]]),
      ),
    ).toBeNull();
    expect(
      service.acceptUpdate(
        's-1',
        boardId,
        userId,
        awarenessUpdate([
          [1, 2, { x: 1 }],
          [2, 2, { x: 2 }],
        ]),
      ),
    ).toBeNull();

    // Второй сокет не может привязаться к тому же clientID.
    expect(
      service.acceptUpdate(
        's-2',
        boardId,
        otherUserId,
        awarenessUpdate([[1, 1, {}]]),
      ),
    ).toBeNull();
  });

  it('не пересылает устаревший clock и битые данные', () => {
    const service = new AwarenessService();
    service.acceptUpdate(
      's-1',
      boardId,
      userId,
      awarenessUpdate([[7, 5, { x: 1 }]]),
    );

    expect(
      service.acceptUpdate(
        's-1',
        boardId,
        userId,
        awarenessUpdate([[7, 4, { x: 2 }]]),
      ),
    ).toBeNull();
    expect(
      service.acceptUpdate('s-1', boardId, userId, new Uint8Array([255])),
    ).toBeNull();

    const newer = awarenessUpdate([[7, 6, { x: 3 }]]);
    expect(service.acceptUpdate('s-1', boardId, userId, newer)).toEqual({
      boardId,
      item: { update: newer, userId },
    });
  });

  it('отклоняет состояние с равным clock, но принимает удаление с ним', () => {
    const service = new AwarenessService();
    const initial = awarenessUpdate([[7, 5, { x: 1 }]]);
    service.acceptUpdate('s-1', boardId, userId, initial);

    // Ненулевое состояние с тем же clock не заменяет текущее.
    expect(
      service.acceptUpdate(
        's-1',
        boardId,
        userId,
        awarenessUpdate([[7, 5, { x: 2 }]]),
      ),
    ).toBeNull();
    expect(service.statesForBoard(boardId)).toEqual([
      { userId, update: initial },
    ]);

    // Удаление с равным clock применяется.
    const removal = awarenessUpdate([[7, 5, null]]);
    expect(service.acceptUpdate('s-1', boardId, userId, removal)).toEqual({
      boardId,
      item: { update: removal, userId },
    });
    expect(service.statesForBoard(boardId)).toEqual([]);

    // Повторный null с тем же clock уже ничего не меняет.
    expect(service.acceptUpdate('s-1', boardId, userId, removal)).toBeNull();
    expect(service.statesForBoard(boardId)).toEqual([]);
  });

  it('при отключении рассылает удаление с увеличенным clock', () => {
    const service = new AwarenessService();
    service.acceptUpdate(
      's-1',
      boardId,
      userId,
      awarenessUpdate([[7, 2, { x: 1 }]]),
    );

    const removal = service.removeSocket('s-1');
    expect(removal).not.toBeNull();
    expect(removal?.item.userId).toBe(userId);
    expect(
      removal?.item.update && decodeAwareness(removal.item.update),
    ).toEqual([{ clientID: 7, clock: 3, state: null }]);
    expect(service.statesForBoard(boardId)).toEqual([]);
    expect(service.removeSocket('s-1')).toBeNull();
  });

  it('держит clientID независимо на разных досках', () => {
    const service = new AwarenessService();
    const otherBoard = randomUUID();
    const first = awarenessUpdate([[1, 1, { cursor: 1 }]]);
    const second = awarenessUpdate([[1, 1, { cursor: 2 }]]);

    expect(service.acceptUpdate('s-1', boardId, userId, first)).toEqual({
      boardId,
      item: { update: first, userId },
    });
    expect(
      service.acceptUpdate('s-2', otherBoard, otherUserId, second),
    ).toEqual({
      boardId: otherBoard,
      item: { update: second, userId: otherUserId },
    });

    expect(service.statesForBoard(boardId)).toEqual([
      { userId, update: first },
    ]);
    expect(service.statesForBoard(otherBoard)).toEqual([
      { userId: otherUserId, update: second },
    ]);

    service.removeSocket('s-1');
    expect(service.statesForBoard(otherBoard)).toEqual([
      { userId: otherUserId, update: second },
    ]);
  });

  it('отдаёт новому участнику текущие состояния доски, сгруппированные по userId', () => {
    const service = new AwarenessService();
    const otherBoard = randomUUID();
    const userA = randomUUID();
    const userB = randomUUID();

    service.acceptUpdate(
      's-a1',
      boardId,
      userA,
      awarenessUpdate([[1, 1, { cursor: 1 }]]),
    );
    service.acceptUpdate(
      's-a2',
      boardId,
      userA,
      awarenessUpdate([[2, 1, { cursor: 2 }]]),
    );
    service.acceptUpdate(
      's-b',
      boardId,
      userB,
      awarenessUpdate([[3, 1, { cursor: 3 }]]),
    );
    service.acceptUpdate(
      's-other',
      otherBoard,
      userA,
      awarenessUpdate([[4, 1, { cursor: 4 }]]),
    );

    const states = service.statesForBoard(boardId);
    expect(states).toHaveLength(2);

    const forA = states.find((item) => item.userId === userA);
    expect(forA && decodeAwareness(forA.update)).toEqual([
      { clientID: 1, clock: 1, state: { cursor: 1 } },
      { clientID: 2, clock: 1, state: { cursor: 2 } },
    ]);
    const forB = states.find((item) => item.userId === userB);
    expect(forB && decodeAwareness(forB.update)).toEqual([
      { clientID: 3, clock: 1, state: { cursor: 3 } },
    ]);
  });
});
