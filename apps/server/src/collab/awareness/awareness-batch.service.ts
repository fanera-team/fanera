import type { AwarenessUpdateItem } from '@fanera/contracts';
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { COLLAB_LIMITS } from '../collab-limits.js';

type BoardBatch = {
  items: AwarenessUpdateItem[];
  timer: NodeJS.Timeout;
  flush: (items: AwarenessUpdateItem[]) => void;
};

/**
 * Склейка awareness-событий для больших комнат: websocket.md §2 требует
 * отправлять обновления пачками раз в 50 мс, если на доске больше 10 человек.
 * Решение о склейке и ключ пачки (доска) живут здесь, шлюз только рассылает.
 */
@Injectable()
export class AwarenessBatchService implements OnModuleDestroy {
  private readonly batches = new Map<string, BoardBatch>();

  /**
   * Ставит обновление в пачку доски, если людей на ней больше порога.
   * `false` — комната небольшая и пачки нет, событие нужно отправить сразу.
   * Открытая пачка принимает события при любом числе участников, чтобы
   * удаления и обновления одной комнаты не обгоняли друг друга.
   */
  enqueue(
    boardId: string,
    userCount: number,
    item: AwarenessUpdateItem,
    flush: (items: AwarenessUpdateItem[]) => void,
  ): boolean {
    const existing = this.batches.get(boardId);
    if (existing) {
      existing.items.push(item);
      return true;
    }

    if (userCount <= COLLAB_LIMITS.awareness.batchThreshold) return false;

    const batch: BoardBatch = {
      items: [item],
      flush,
      timer: setTimeout(() => {
        this.batches.delete(boardId);
        batch.flush(batch.items);
      }, COLLAB_LIMITS.awareness.batchIntervalMs),
    };

    this.batches.set(boardId, batch);
    return true;
  }

  onModuleDestroy(): void {
    for (const batch of this.batches.values()) {
      clearTimeout(batch.timer);
    }
    this.batches.clear();
  }
}
