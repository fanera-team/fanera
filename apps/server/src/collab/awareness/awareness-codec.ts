import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import { isRecord } from '../../common/is-record.js';

/** Состояние awareness по контракту y-protocols: объект или null (удаление). */
export type AwarenessState = Record<string, unknown> | null;

function isAwarenessState(value: unknown): value is AwarenessState {
  return value === null || isRecord(value);
}

export type AwarenessEntry = {
  clientID: number;
  clock: number;
  state: AwarenessState;
};

/** Разбирает бинарный update формата y-protocols/awareness; битый — `null`. */
export function decodeAwarenessUpdate(
  update: Uint8Array,
): AwarenessEntry[] | null {
  try {
    const decoder = decoding.createDecoder(update);
    const count = decoding.readVarUint(decoder);

    const entries: AwarenessEntry[] = [];
    for (let index = 0; index < count; index += 1) {
      const clientID = decoding.readVarUint(decoder);
      const clock = decoding.readVarUint(decoder);
      const state: unknown = JSON.parse(decoding.readVarString(decoder));

      if (!isAwarenessState(state)) return null;
      // Состояние позже сериализуется в encodeAwarenessEntries: глубоко
      // вложенный JSON может упасть там в JSON.stringify, поэтому проверяем
      // сериализуемость здесь, внутри try, до сохранения.
      if (JSON.stringify(state) === undefined) return null;

      entries.push({ clientID, clock, state });
    }

    return decoding.hasContent(decoder) ? null : entries;
  } catch {
    return null;
  }
}

/** Собирает состояния в бинарный update формата y-protocols/awareness. */
export function encodeAwarenessEntries(entries: AwarenessEntry[]): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, entries.length);

  for (const entry of entries) {
    encoding.writeVarUint(encoder, entry.clientID);
    encoding.writeVarUint(encoder, entry.clock);
    encoding.writeVarString(encoder, JSON.stringify(entry.state));
  }

  return encoding.toUint8Array(encoder);
}
