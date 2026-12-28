import {
  docUpdatePayloadSchema,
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
