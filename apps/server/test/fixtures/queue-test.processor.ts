import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { queueRegistry } from '../../src/infra/bullmq/queue.registry.js';

function createDeferred(): {
  promise: Promise<void>;
  resolve: () => void;
} {
  let resolve = (): void => {};
  const promise = new Promise<void>((promiseResolve) => {
    resolve = promiseResolve;
  });

  return { promise, resolve };
}

/** Тестовый транспорт для проверки прохождения job через BullMQ worker. */
@Processor('maintenance', {
  concurrency: queueRegistry.maintenance.concurrency,
})
export class QueueTestProcessor extends WorkerHost {
  private readonly activeJobStarted = createDeferred();
  private readonly releaseActiveJobSignal = createDeferred();

  waitForActiveJobStarted(): Promise<void> {
    return this.activeJobStarted.promise;
  }

  releaseActiveJob(): void {
    this.releaseActiveJobSignal.resolve();
  }

  async process(job: Job<{ value: string }>): Promise<{ value: string }> {
    if (job.name === 'worker-graceful-shutdown-active') {
      this.activeJobStarted.resolve();
      await this.releaseActiveJobSignal.promise;
    }

    return { value: job.data.value };
  }
}
