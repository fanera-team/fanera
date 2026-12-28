import * as encoding from 'lib0/encoding';
import {
  decodeAwarenessUpdate,
  encodeAwarenessEntries,
} from '../../awareness/awareness-codec.js';

// Байты формата y-protocols/awareness: count=1, clientID=42, clock=1,
// JSON {"cursor":{"x":1,"y":2}}.
const WIRE = new Uint8Array([
  1, 42, 1, 24, 123, 34, 99, 117, 114, 115, 111, 114, 34, 58, 123, 34, 120, 34,
  58, 49, 44, 34, 121, 34, 58, 50, 125, 125,
]);

describe('awareness-codec', () => {
  it('читает и пишет формат y-protocols/awareness', () => {
    const entry = { clientID: 42, clock: 1, state: { cursor: { x: 1, y: 2 } } };

    expect(decodeAwarenessUpdate(WIRE)).toEqual([entry]);
    expect(encodeAwarenessEntries([entry])).toEqual(WIRE);
  });

  it('отклоняет битый update и лишние байты', () => {
    expect(decodeAwarenessUpdate(new Uint8Array([255]))).toBeNull();
    expect(decodeAwarenessUpdate(new Uint8Array([...WIRE, 0]))).toBeNull();
  });

  it('принимает объект и null, отклоняет скаляры и массивы', () => {
    // Произвольный JSON на проводе: кодируем вручную, минуя типы кодека.
    const encodeRawState = (state: unknown) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 1);
      encoding.writeVarUint(encoder, 42);
      encoding.writeVarUint(encoder, 1);
      encoding.writeVarString(encoder, JSON.stringify(state));
      return encoding.toUint8Array(encoder);
    };

    expect(
      decodeAwarenessUpdate(encodeRawState({ cursor: { x: 1, y: 2 } })),
    ).toEqual([{ clientID: 42, clock: 1, state: { cursor: { x: 1, y: 2 } } }]);
    expect(decodeAwarenessUpdate(encodeRawState(null))).toEqual([
      { clientID: 42, clock: 1, state: null },
    ]);
    for (const invalid of [42, false, 'text', []]) {
      expect(decodeAwarenessUpdate(encodeRawState(invalid))).toBeNull();
    }
  });

  it('отклоняет состояние, которое не сериализуется в строку', () => {
    // Глубина 8150 даёт JSON ~16 307 байт: меньше лимита awareness 16 КБ,
    // но JSON.stringify на таком вложении падает с RangeError.
    const depth = 8150;
    const rawState = `{"c":${'['.repeat(depth)}1${']'.repeat(depth)}}`;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 1);
    encoding.writeVarUint(encoder, 42);
    encoding.writeVarUint(encoder, 1);
    encoding.writeVarString(encoder, rawState);
    const update = encoding.toUint8Array(encoder);

    expect(update.byteLength).toBeLessThanOrEqual(16 * 1024);
    expect(decodeAwarenessUpdate(update)).toBeNull();
  });
});
