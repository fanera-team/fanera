import {
  awarenessUpdateEventSchema,
  docUpdateAckSchema,
  docUpdatePayloadSchema,
  presenceSnapshotSchema,
  syncChunkAckSchema,
  syncChunkPayloadSchema,
  syncStep1PayloadSchema,
  syncStep1SuccessSchema,
} from '@fanera/contracts';

describe('Контракт socket.io: бинарные поля', () => {
  it('принимает Uint8Array и Buffer', () => {
    const bytes = new Uint8Array([1, 2, 3]);

    const fromUint8 = syncStep1PayloadSchema.parse({ stateVector: bytes });
    const fromBuffer = docUpdatePayloadSchema.parse({
      update: Buffer.from([4, 5]),
    });

    expect(fromUint8.stateVector).toBeInstanceOf(Uint8Array);
    expect(Array.from(fromUint8.stateVector)).toEqual([1, 2, 3]);
    expect(fromBuffer.update).toBeInstanceOf(Uint8Array);
    expect(Array.from(fromBuffer.update)).toEqual([4, 5]);
  });

  it('нормализует ArrayBuffer из браузера в Uint8Array', () => {
    const stateVector = new Uint8Array([1, 2, 3]).buffer;
    const update = new Uint8Array([4, 5]).buffer;

    const payload = syncStep1PayloadSchema.parse({ stateVector });
    expect(payload.stateVector).toBeInstanceOf(Uint8Array);
    expect(Array.from(payload.stateVector)).toEqual([1, 2, 3]);

    const ack = syncStep1SuccessSchema.parse({
      update,
      stateVector,
      n: 1,
    });
    expect(ack.update).toBeInstanceOf(Uint8Array);
    expect(Array.from(ack.update)).toEqual([4, 5]);
    expect(ack.stateVector).toBeInstanceOf(Uint8Array);
    expect(Array.from(ack.stateVector)).toEqual([1, 2, 3]);
  });

  it('отклоняет не бинарные значения', () => {
    expect(
      syncStep1PayloadSchema.safeParse({ stateVector: 'abc' }).success,
    ).toBe(false);
    expect(
      syncStep1PayloadSchema.safeParse({ stateVector: [1, 2, 3] }).success,
    ).toBe(false);
  });
});

const VALID_UUID = 'b5c1c1d0-8f5e-4f6c-9e5e-3f8a7b6c5d4e';

describe('Контракт socket.io: новые события и ack', () => {
  it('sync:chunk отклоняет index >= total', () => {
    expect(
      syncChunkPayloadSchema.safeParse({
        transferId: VALID_UUID,
        index: 2,
        total: 2,
        bytes: new Uint8Array([1, 2, 3]),
      }).success,
    ).toBe(false);
  });

  it('sync:chunk ack отклоняет форму, не подходящую ни под один ответ', () => {
    expect(syncChunkAckSchema.safeParse({ ok: true }).success).toBe(false);
    expect(
      syncChunkAckSchema.safeParse({ ok: false, code: 'UNKNOWN' }).success,
    ).toBe(false);
  });

  it('doc:update ack требует n у успеха и код из контракта у отказа', () => {
    expect(docUpdateAckSchema.safeParse({ ok: true }).success).toBe(false);
    expect(
      docUpdateAckSchema.safeParse({ ok: false, code: 'UNKNOWN' }).success,
    ).toBe(false);
  });

  it('awareness:update отклоняет не-бинарный update и невалидный userId', () => {
    expect(
      awarenessUpdateEventSchema.safeParse({
        update: 'abc',
        userId: VALID_UUID,
      }).success,
    ).toBe(false);
    expect(
      awarenessUpdateEventSchema.safeParse([
        { update: new Uint8Array([1]), userId: 'not-a-uuid' },
      ]).success,
    ).toBe(false);
  });

  it('presence:snapshot отклоняет неверные роль и цвет', () => {
    const user = {
      userId: VALID_UUID,
      name: 'Иван',
      avatarUrl: null,
      color: '#3B82F6',
      role: 'editor',
    };

    // Неверные роль и цвет проверяем по отдельности, чтобы регрессия одной
    // проверки не маскировалась другой.
    expect(
      presenceSnapshotSchema.safeParse({
        users: [{ ...user, role: 'admin' }],
      }).success,
    ).toBe(false);
    expect(
      presenceSnapshotSchema.safeParse({
        users: [{ ...user, color: 'blue' }],
      }).success,
    ).toBe(false);
  });
});
