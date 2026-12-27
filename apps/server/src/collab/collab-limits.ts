/** Порог, после которого правка идёт кусками: лимит `doc:update` и размер куска. */
const UPDATE_CHUNK_BYTES = 512 * 1024;

export const COLLAB_LIMITS = {
  /** Опции socket.io-сервера: лимит сообщения и heartbeat. */
  socket: {
    /** Больше этого socket.io рвёт соединение до обработчика. */
    maxBytes: 1_000_000,
    /** Сумма с pingTimeout должна быть ≤ 30 с: presence пропадает при обрыве (AC-4.4). */
    pingIntervalMs: 10_000,
    pingTimeoutMs: 10_000,
  },

  docUpdate: {
    /** Правка больше этого размера получает `TOO_LARGE`: клиент шлёт кусками. */
    maxBytes: UPDATE_CHUNK_BYTES,
    ratePerSecond: 30,
    burst: 60,
  },

  awareness: {
    ratePerSecond: 20,
    burst: 20,
    /** Слишком большой курсор не ретранслируем и не храним в памяти. */
    maxBytes: 16 * 1024,
    /** Большие комнаты получают awareness пачками раз в 50 мс. */
    batchThreshold: 10,
    batchIntervalMs: 50,
  },

  transfer: {
    chunkMaxBytes: UPDATE_CHUNK_BYTES,
    /** Ограничивает размер массива chunks даже при мелких кусках. */
    maxChunks: 1024,
    maxBytes: 12 * 1024 * 1024,
    timeoutMs: 60_000,
  },

  elements: {
    softLimit: 10_000,
    hardLimit: 20_000,
  },
} as const;
