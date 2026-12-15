import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { queueRegistry } from '../../src/infra/bullmq/queue.registry.js';

/** Тестовый транспорт для проверки прохождения job через BullMQ worker. */
@Processor('maintenance', {
  concurrency: queueRegistry.maintenance.concurrency,
  limiter: queueRegistry.maintenance.limiter,
})
export class QueueTestProcessor extends WorkerHost {
  async process(job: Job<{ value: string }>): Promise<{ value: string }> {
    return { value: job.data.value };
  }
}
