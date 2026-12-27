import type { SocketErrorCode, SyncChunkPayload } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import { COLLAB_LIMITS } from '../collab-limits.js';

export type SyncChunkErrorCode = Extract<
  SocketErrorCode,
  'INVALID_UPDATE' | 'TOO_LARGE' | 'TRANSFER_EXPIRED'
>;

export type SyncChunkResult =
  | { kind: 'chunk'; next: number }
  | { kind: 'complete'; update: Uint8Array }
  | { kind: 'error'; code: SyncChunkErrorCode };

type Transfer = {
  transferId: string;
  total: number;
  nextIndex: number;
  chunks: Uint8Array[];
  receivedBytes: number;
  timer: NodeJS.Timeout;
};

/**
 * Сборка больших update из кусков `sync:chunk` (Р-36, websocket.md §4.3).
 * Куски нельзя применять по отдельности: сервер копит их в памяти и
 * отдаёт целый update только после последнего куска.
 */
@Injectable()
export class SyncChunkService {
  private readonly transfers = new Map<string, Transfer>();
  /** Последний просроченный transferId: следующий кусок получит TRANSFER_EXPIRED. */
  private readonly expired = new Map<string, string>();

  accept(socketId: string, payload: SyncChunkPayload): SyncChunkResult {
    const transfer = this.transfers.get(socketId);

    if (!transfer) return this.acceptInitialChunk(socketId, payload);

    if (
      payload.transferId !== transfer.transferId ||
      payload.total !== transfer.total ||
      payload.index !== transfer.nextIndex
    ) {
      this.clear(socketId, transfer);
      return this.error('INVALID_UPDATE');
    }

    return this.handleChunk(socketId, transfer, payload);
  }

  /** Кусок без активной передачи: с него начинается новая передача или отказ. */
  private acceptInitialChunk(
    socketId: string,
    payload: SyncChunkPayload,
  ): SyncChunkResult {
    if (this.expired.get(socketId) === payload.transferId) {
      this.expired.delete(socketId);
      return this.error('TRANSFER_EXPIRED');
    }

    if (payload.total > COLLAB_LIMITS.transfer.maxChunks) {
      return this.error('TOO_LARGE');
    }
    if (payload.index !== 0) return this.error('INVALID_UPDATE');

    const transfer: Transfer = {
      transferId: payload.transferId,
      total: payload.total,
      nextIndex: 0,
      chunks: [],
      receivedBytes: 0,
      timer: setTimeout(() => {
        this.expire(socketId, transfer);
      }, COLLAB_LIMITS.transfer.timeoutMs),
    };
    this.transfers.set(socketId, transfer);

    return this.handleChunk(socketId, transfer, payload);
  }

  /** Обрыв соединения или завершение: начатая передача больше не нужна. */
  drop(socketId: string): void {
    const transfer = this.transfers.get(socketId);
    if (transfer) this.clear(socketId, transfer);
    this.expired.delete(socketId);
  }

  private handleChunk(
    socketId: string,
    transfer: Transfer,
    payload: SyncChunkPayload,
  ): SyncChunkResult {
    const payloadSize = payload.bytes.byteLength;

    if (payloadSize === 0) {
      this.clear(socketId, transfer);
      return this.error('INVALID_UPDATE');
    }

    if (
      payloadSize > COLLAB_LIMITS.transfer.chunkMaxBytes ||
      transfer.receivedBytes + payloadSize > COLLAB_LIMITS.transfer.maxBytes
    ) {
      this.clear(socketId, transfer);
      return this.error('TOO_LARGE');
    }

    transfer.chunks.push(payload.bytes);
    transfer.receivedBytes += payloadSize;
    transfer.nextIndex += 1;

    if (transfer.nextIndex === transfer.total) {
      const update = concatChunks(transfer.chunks, transfer.receivedBytes);
      this.clear(socketId, transfer);
      return { kind: 'complete', update };
    }

    return { kind: 'chunk', next: transfer.nextIndex };
  }

  private clear(socketId: string, transfer: Transfer): void {
    clearTimeout(transfer.timer);
    this.transfers.delete(socketId);
  }

  private expire(socketId: string, transfer: Transfer): void {
    this.clear(socketId, transfer);
    this.expired.set(socketId, transfer.transferId);
  }

  private error(code: SyncChunkErrorCode): SyncChunkResult {
    return { kind: 'error', code };
  }
}

function concatChunks(chunks: Uint8Array[], totalBytes: number): Uint8Array {
  const result = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}
