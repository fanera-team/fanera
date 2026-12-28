import type { PresenceUser, Role } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';

export type PresenceParticipant = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: Role;
};

type UserPresence = {
  sockets: Set<string>;
  participant: PresenceParticipant;
};

type BoardPresence = {
  users: Map<string, UserPresence>;
  userIdBySocket: Map<string, string>;
};

/** Фиксированная палитра цветов курсоров: одинаковый userId — одинаковый цвет. */
const CURSOR_COLORS = [
  '#F97316',
  '#10B981',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#EF4444',
  '#14B8A6',
  '#EAB308',
] as const;

/**
 * Список присутствующих на доске в памяти процесса.
 * Presence эфемерен: при выгрузке коллаборации он пропадает вместе с сокетами.
 * Несколько вкладок одного пользователя схлопываются в одну запись.
 * Состояние локально для инстанса; при нескольких инстансах общий снимок
 * должен собираться с учётом всех (T2-10, websocket.md §3).
 */
@Injectable()
export class PresenceService {
  private readonly boards = new Map<string, BoardPresence>();

  join(
    boardId: string,
    socketId: string,
    participant: PresenceParticipant,
  ): void {
    let board = this.boards.get(boardId);
    if (!board) {
      board = { users: new Map(), userIdBySocket: new Map() };
      this.boards.set(boardId, board);
    }

    board.userIdBySocket.set(socketId, participant.userId);
    const existing = board.users.get(participant.userId);
    if (existing) {
      existing.sockets.add(socketId);
      existing.participant = participant;
      return;
    }

    board.users.set(participant.userId, {
      sockets: new Set([socketId]),
      participant,
    });
  }

  leave(boardId: string, socketId: string): void {
    const board = this.boards.get(boardId);
    if (!board) return;

    const userId = board.userIdBySocket.get(socketId);
    if (!userId) return;

    board.userIdBySocket.delete(socketId);
    const user = board.users.get(userId);
    if (!user) return;

    user.sockets.delete(socketId);
    if (user.sockets.size > 0) return;

    board.users.delete(userId);
    if (board.users.size === 0) this.boards.delete(boardId);
  }

  /** Уникальные пользователи доски; порядок стабильный — по `userId`. */
  snapshot(boardId: string): PresenceUser[] {
    const board = this.boards.get(boardId);
    if (!board) return [];

    return [...board.users.values()]
      .map((user) => toPresenceUser(user.participant))
      .sort((a, b) => a.userId.localeCompare(b.userId));
  }

  /** Число уникальных людей на доске — от него зависит склейка awareness. */
  userCount(boardId: string): number {
    return this.boards.get(boardId)?.users.size ?? 0;
  }
}

function toPresenceUser(participant: PresenceParticipant): PresenceUser {
  return {
    userId: participant.userId,
    name: participant.name,
    avatarUrl: participant.avatarUrl,
    color: colorFor(participant.userId),
    role: participant.role,
  };
}

function colorFor(userId: string): string {
  let hash = 2166136261;
  for (let index = 0; index < userId.length; index += 1) {
    hash ^= userId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return CURSOR_COLORS[(hash >>> 0) % CURSOR_COLORS.length];
}
