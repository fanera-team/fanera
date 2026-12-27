import { queueRegistry, type QueueName } from './queue.registry.js';

export type JobIdQueueName = {
  [K in QueueName]: (typeof queueRegistry)[K] extends {
    deduplication: 'jobId';
  }
    ? K
    : never;
}[QueueName];

/**
 * Строит jobId из префикса очереди и идентификаторов.
 * Двоеточие нельзя использовать: BullMQ использует его как разделитель Redis.
 */
export function buildJobId(
  queueName: JobIdQueueName,
  ...parts: readonly string[]
): string {
  const definition = queueRegistry[queueName];
  const segments = [definition.jobIdPrefix, ...parts];

  if (
    segments.some((segment) => segment.length === 0 || segment.includes(':'))
  ) {
    throw new Error('jobId segments must be non-empty and contain no colon');
  }

  return segments.join('-');
}
