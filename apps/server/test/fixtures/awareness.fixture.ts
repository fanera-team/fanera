import {
  type AwarenessEntry,
  type AwarenessState,
  decodeAwarenessUpdate,
  encodeAwarenessEntries,
} from '../../src/collab/awareness/awareness-codec.js';

export type AwarenessTuple = [
  clientID: number,
  clock: number,
  state: AwarenessState,
];

/** Кодирует awareness update из кортежей `[clientID, clock, state]`. */
export function awarenessUpdate(entries: AwarenessTuple[]): Uint8Array {
  return encodeAwarenessEntries(
    entries.map(([clientID, clock, state]) => ({ clientID, clock, state })),
  );
}

/** Декодирует awareness update; битые данные — пустой список. */
export function decodeAwareness(update: Uint8Array): AwarenessEntry[] {
  return decodeAwarenessUpdate(update) ?? [];
}
