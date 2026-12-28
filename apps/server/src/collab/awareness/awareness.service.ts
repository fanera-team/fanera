import type { AwarenessUpdateItem } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import {
  type AwarenessEntry,
  type AwarenessState,
  decodeAwarenessUpdate,
  encodeAwarenessEntries,
} from './awareness-codec.js';

type ClientState = {
  /**
   * Логический счётчик версий awareness-состояния у этого clientID (не время):
   * клиент увеличивает его на каждое изменение, по нему отбрасываются
   * устаревшие update.
   */
  clock: number;
  state: AwarenessState;
  userId: string;
};

/** Какой awareness-клиент закреплён за сокетом. */
type AwarenessClient = {
  boardId: string;
  userId: string;
  /* clientID уникален только внутри Y.Doc доски */
  clientID: number;
};

export type AwarenessRelay = {
  boardId: string;
  item: AwarenessUpdateItem;
};

/**
 * Awareness — эфемерное состояние участника (курсор, выделение, имя),
 * которое не хранится в Y.Doc и БД: живёт, пока открыта вкладка.
 * На сервере запоминает, какой clientID принадлежит сокету,
 * не даёт подменить чужой clientID и отдаёт обновления с `userId` сокета.
 * Состояния локальны для инстанса; при нескольких инстансах текущие
 * состояния доски должны собираться с учётом всех (T2-10, websocket.md §3).
 */
@Injectable()
export class AwarenessService {
  /** boardId → clientID → состояние */
  private readonly statesByBoard = new Map<string, Map<number, ClientState>>();
  private readonly clientBySocket = new Map<string, AwarenessClient>();

  /**
   * Проверяет update и запоминает состояния. Возвращает `null`, если update
   * битый, содержит чужой clientID или не изменил известное состояние.
   */
  acceptUpdate(
    socketId: string,
    boardId: string,
    userId: string,
    update: Uint8Array,
  ): AwarenessRelay | null {
    const entries = decodeAwarenessUpdate(update);
    if (entries === null || entries.length === 0) return null;

    // чужой/занятый clientID
    if (!this.bindSocketToClient(socketId, boardId, userId, entries))
      return null;
    // устаревший update
    if (!this.applyEntries(boardId, userId, entries)) return null;

    return { boardId, item: { update, userId } };
  }

  /**
   * Снимает состояния сокета при отключении и возвращает update-удаление,
   * чтобы чужие курсоры пропали сразу, а не через таймаут awareness.
   */
  removeSocket(socketId: string): AwarenessRelay | null {
    const client = this.clientBySocket.get(socketId);
    if (!client) return null;
    this.clientBySocket.delete(socketId);

    const { boardId, userId, clientID } = client;
    const removed = this.removeState(boardId, clientID);
    // Клиент уже сам сообщил об уходе — рассылать нечего.
    if (!removed || removed.state === null) return null;

    // Удаление уходит с тем же clock: y-protocols принимает null с равной
    // версией, а следующее состояние с clock + 1 уже проходит как более новое.
    const update = encodeAwarenessEntries([
      { clientID, clock: removed.clock, state: null },
    ]);
    return { boardId, item: { update, userId } };
  }

  /** Текущие состояния доски для нового участника, сгруппированные по userId. */
  statesForBoard(boardId: string): AwarenessUpdateItem[] {
    const states = this.statesByBoard.get(boardId);
    if (!states) return [];

    const entriesByUser = new Map<string, AwarenessEntry[]>();

    for (const [clientID, clientState] of states) {
      const { userId, clock, state } = clientState;
      if (state === null) continue;

      const entries = entriesByUser.get(userId) ?? [];
      entries.push({ clientID, clock, state });
      entriesByUser.set(userId, entries);
    }

    return Array.from(entriesByUser, ([userId, entries]) => ({
      userId,
      update: encodeAwarenessEntries(entries),
    }));
  }

  /**
   * Закрепляет за сокетом clientID из первого update (если тот ещё свободен
   * на доске) или проверяет существующую привязку. Возвращает привязку,
   * либо `null`, если обновлять состояние от этого сокета нельзя.
   * `entries` не должен быть пустым.
   */
  private bindSocketToClient(
    socketId: string,
    boardId: string,
    userId: string,
    entries: AwarenessEntry[],
  ): AwarenessClient | null {
    // Update должен относиться к одному clientID.
    const { clientID } = entries[0];
    if (!entries.every((entry) => entry.clientID === clientID)) return null;

    const existingBinding = this.clientBySocket.get(socketId);
    if (existingBinding) {
      return existingBinding.boardId === boardId &&
        existingBinding.clientID === clientID
        ? existingBinding
        : null;
    }

    // Первый update: clientID должен быть свободен на доске.
    if (this.statesByBoard.get(boardId)?.has(clientID)) return null;

    const newBinding: AwarenessClient = { boardId, userId, clientID };
    this.clientBySocket.set(socketId, newBinding);
    return newBinding;
  }

  /** Сохраняет свежие записи. Возвращает `true`, если что-то изменилось. */
  private applyEntries(
    boardId: string,
    userId: string,
    entries: AwarenessEntry[],
  ): boolean {
    const states =
      this.statesByBoard.get(boardId) ?? new Map<number, ClientState>();

    let updated = false;
    for (const entry of entries) {
      const { clientID, clock, state } = entry;

      if (!shouldApply(states.get(clientID), entry)) continue;

      states.set(clientID, { clock, state, userId });
      updated = true;
    }
    if (updated) this.statesByBoard.set(boardId, states);
    return updated;
  }

  /** Удаляет состояние клиента и возвращает его; пустую доску тоже убирает. */
  private removeState(
    boardId: string,
    clientID: number,
  ): ClientState | undefined {
    const states = this.statesByBoard.get(boardId);
    const clientState = states?.get(clientID);

    states?.delete(clientID);
    if (states?.size === 0) this.statesByBoard.delete(boardId);

    return clientState;
  }
}

function shouldApply(
  previous: ClientState | undefined,
  entry: AwarenessEntry,
): boolean {
  if (!previous) return true;

  const isNewer = entry.clock > previous.clock;
  // Удаление с тем же clock применяется только к существующему состоянию:
  // так y-protocols отличает «клиент ушёл» от устаревшего обновления.
  const isRemoval =
    entry.clock === previous.clock &&
    entry.state === null &&
    previous.state !== null;

  return isNewer || isRemoval;
}
