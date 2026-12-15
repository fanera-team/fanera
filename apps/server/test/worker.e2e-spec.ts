import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { Queue, QueueEvents } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { QueueTestProcessor } from './fixtures/queue-test.processor.js';
import { QueueTestModule } from './fixtures/queue-test.module.js';

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeout: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      reject(new Error(`Ожидание превысило ${timeoutMs} мс`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeout) {
      clearTimeout(timeout);
    }
  });
}

describe('BullMQ worker (e2e)', () => {
  it('обрабатывает добавленную в очередь задачу', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [QueueTestModule],
    }).compile();
    const app = moduleRef.createNestApplication();

    let queueEvents: QueueEvents | undefined;

    try {
      await app.init();

      const queue = app.get<Queue>(getQueueToken('maintenance'));
      queueEvents = new QueueEvents('maintenance', {
        connection: queue.opts.connection,
      });
      await queueEvents.waitUntilReady();

      const job = await queue.add(
        'worker-smoke-test',
        { value: 'processed' },
        { jobId: `worker-test-${randomUUID()}` },
      );

      await expect(job.waitUntilFinished(queueEvents, 10_000)).resolves.toEqual(
        {
          value: 'processed',
        },
      );
    } finally {
      await queueEvents?.close();
      await app.close();
    }
  });

  it('завершает активную задачу и не берёт новые при graceful shutdown', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [QueueTestModule],
    }).compile();
    const app = moduleRef.createNestApplication();

    let queueEvents: QueueEvents | undefined;
    let processor: QueueTestProcessor | undefined;
    let appClosePromise: Promise<void> | undefined;
    let appClosed = false;
    let inspectionQueue: Queue | undefined;

    try {
      await app.init();

      const testProcessor = app.get(QueueTestProcessor);
      processor = testProcessor;
      const queue = app.get<Queue>(getQueueToken('maintenance'));
      queueEvents = new QueueEvents('maintenance', {
        connection: queue.opts.connection,
      });
      await queueEvents.waitUntilReady();

      const activeJob = await queue.add(
        'worker-graceful-shutdown-active',
        { value: 'active' },
        { jobId: `worker-active-${randomUUID()}` },
      );
      const queuedJobId = `worker-queued-${randomUUID()}`;
      await queue.add(
        'worker-graceful-shutdown-queued',
        { value: 'queued' },
        { jobId: queuedJobId },
      );

      await testProcessor.waitForActiveJobStarted();

      appClosePromise = app.close();
      await expect(
        Promise.race([
          appClosePromise.then(() => 'closed'),
          delay(100).then(() => 'pending'),
        ]),
      ).resolves.toBe('pending');

      testProcessor.releaseActiveJob();
      await expect(
        activeJob.waitUntilFinished(queueEvents, 10_000),
      ).resolves.toEqual({ value: 'active' });
      await withTimeout(appClosePromise, 10_000);
      appClosed = true;

      inspectionQueue = new Queue('maintenance', {
        connection: queue.opts.connection,
      });
      await inspectionQueue.waitUntilReady();
      const queuedJob = await inspectionQueue.getJob(queuedJobId);

      expect(queuedJob).toBeDefined();
      await expect(queuedJob?.getState()).resolves.toBe('waiting');
      await queuedJob?.remove();
    } finally {
      processor?.releaseActiveJob();
      await inspectionQueue?.close();
      await queueEvents?.close();
      if (!appClosed) {
        await (appClosePromise ?? app.close());
      }
    }
  });
});
