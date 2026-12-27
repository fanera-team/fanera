import { availableParallelism } from 'node:os';
import type { DefaultJobOptions, RateLimiterOptions } from 'bullmq';

// BullMQ измеряет age в секундах.
const DAY = 24 * 60 * 60;

/**
 * Временная политика хранения упавших джоб для всех очередей: пока у
 * очередей нет процессоров, значение не из чего выводить. Когда появится
 * процессор или продюсер очереди, пересмотрите это значение и поправьте
 * здесь. См. docs/system-design/database/redis.md#queue-bullmq.
 */
const provisionalRemoveOnFail = { count: 200, age: 7 * DAY };

/**
 * Описание очереди.
 *
 * Имя очереди — ключ объекта queueRegistry, поэтому отдельного поля name нет:
 * добавление очереди в реестр одновременно задаёт её имя.
 */
interface QueueDefinitionBase {
  /**
   * Опции джоб по умолчанию для этой очереди: `removeOnComplete`,
   * `removeOnFail`, `attempts`, `backoff`. BullMQ применяет их при добавлении
   * джоб; отдельная джоб может переопределить их в своих опциях.
   *
   * `attempts` — общее число попыток. BullMQ повторяет любую выброшенную
   * ошибку, поэтому правило «только 429/5xx/таймаут» задаёт процессор
   * (остальные ошибки он помечает как UnrecoverableError).
   */
  defaultJobOptions?: DefaultJobOptions;
  /**
   * Сколько джоб один Worker может выполнять одновременно. Это опция Worker,
   * а не очереди: значение нужно передать процессору. С двумя инстансами
   * worker общая concurrency удваивается.
   */
  concurrency: number;
  /**
   * Ограничение частоты обработки для Worker этой очереди (не более `max`
   * джоб за `duration` мс). Тоже опция Worker, а не defaultJobOptions.
   */
  limiter?: RateLimiterOptions;
}

/**
 * Как очередь защищается от дубликатов джоб:
 * - `jobId` — producer задаёт детерминированный jobId без двоеточия; пока
 *   джоба хранится в Redis, джоба с тем же id не добавится;
 * - `bullmq-deduplication` — джоба передаёт `deduplication.id` (например,
 *   компакция доски);
 * - `none` — дедупликация на уровне отдельной джобы не нужна; для
 *   maintenance её обеспечивает id Job Scheduler, а не jobId.
 */
export type QueueDefinition =
  | (QueueDefinitionBase & {
      deduplication: 'jobId';
      jobIdPrefix: string;
    })
  | (QueueDefinitionBase & {
      deduplication: 'bullmq-deduplication' | 'none';
      jobIdPrefix?: never;
    });

export const queueRegistry = {
  ai: {
    defaultJobOptions: {
      removeOnComplete: { count: 1000 },
      removeOnFail: provisionalRemoveOnFail,
      attempts: 2,
      backoff: { type: 'exponential', delay: 2000 },
    },
    concurrency: 25,
    deduplication: 'jobId',
    jobIdPrefix: 'ai',
  },
  images: {
    defaultJobOptions: {
      removeOnComplete: { count: 1000 },
      removeOnFail: provisionalRemoveOnFail,
      attempts: 3,
    },
    // sharp — CPU-bound; берём число ядер, доступных процессу
    concurrency: availableParallelism(),
    deduplication: 'jobId',
    jobIdPrefix: 'img',
  },
  compaction: {
    defaultJobOptions: {
      removeOnComplete: true,
      removeOnFail: provisionalRemoveOnFail,
      attempts: 5,
    },
    concurrency: 4,
    deduplication: 'bullmq-deduplication',
  },
  versions: {
    defaultJobOptions: {
      removeOnComplete: { count: 1000 },
      removeOnFail: provisionalRemoveOnFail,
      attempts: 5,
    },
    concurrency: 4,
    deduplication: 'jobId',
    jobIdPrefix: 'ver',
  },
  'board-copy': {
    defaultJobOptions: {
      removeOnComplete: { count: 1000 },
      removeOnFail: provisionalRemoveOnFail,
      attempts: 3,
    },
    concurrency: 2,
    deduplication: 'jobId',
    jobIdPrefix: 'copy',
  },
  restore: {
    defaultJobOptions: {
      removeOnComplete: { count: 1000 },
      removeOnFail: provisionalRemoveOnFail,
      attempts: 3,
    },
    concurrency: 4,
    deduplication: 'jobId',
    jobIdPrefix: 'restore',
  },
  notifications: {
    defaultJobOptions: {
      removeOnComplete: { count: 1000 },
      removeOnFail: provisionalRemoveOnFail,
      attempts: 5,
    },
    concurrency: 4,
    limiter: { max: 25, duration: 1000 },
    deduplication: 'jobId',
    jobIdPrefix: 'tg',
  },
  maintenance: {
    defaultJobOptions: {
      removeOnComplete: 1,
      removeOnFail: provisionalRemoveOnFail,
    },
    concurrency: 1,
    deduplication: 'none',
  },
} satisfies Record<string, QueueDefinition>;

/** Имена очередей выводятся из ключей реестра */
export type QueueName = keyof typeof queueRegistry;
