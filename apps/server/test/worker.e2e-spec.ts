import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Queue, QueueEvents } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { QueueTestModule } from './fixtures/queue-test.module.js';
import { QueueTestProcessor } from './fixtures/queue-test.processor.js';
import { TEST_SCHEDULER_ID } from './fixtures/queue-test-scheduler.service.js';

interface TestWorker {
  app: INestApplication;
  queue: Queue<{ value: string }>;
}

async function createTestWorker(): Promise<TestWorker> {
  const moduleRef = await Test.createTestingModule({
    imports: [QueueTestModule],
  }).compile();
  const app = moduleRef.createNestApplication();

  return {
    app,
    queue: moduleRef.get<Queue<{ value: string }>>(
      getQueueToken('maintenance'),
    ),
  };
}

function waitForCompletion(queueEvents: QueueEvents): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      queueEvents.off('completed', onCompleted);
      reject(new Error('Scheduled job was not completed within 10 seconds'));
    }, 10_000);

    const onCompleted = (): void => {
      clearTimeout(timeout);
      resolve();
    };

    queueEvents.once('completed', onCompleted);
  });
}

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
    const worker = await createTestWorker();
    let queueEvents: QueueEvents | undefined;

    try {
      queueEvents = new QueueEvents('maintenance', {
        connection: worker.queue.opts.connection,
      });
      await queueEvents.waitUntilReady();

      const completion = waitForCompletion(queueEvents);
      await worker.app.init();

      const job = await worker.queue.add(
        'worker-smoke-test',
        { value: 'processed' },
        { jobId: `worker-test-${randomUUID()}` },
      );

      await expect(job.waitUntilFinished(queueEvents, 10_000)).resolves.toEqual(
        { value: 'processed' },
      );
      await completion;
    } finally {
      await worker.queue.removeJobScheduler(TEST_SCHEDULER_ID);
      await queueEvents?.close();
      await worker.app.close();
    }
  });

  it('завершает активную задачу и не берёт новые при graceful shutdown', async () => {
    const worker = await createTestWorker();
    let queueEvents: QueueEvents | undefined;
    let processor: QueueTestProcessor | undefined;
    let appClosePromise: Promise<void> | undefined;
    let appClosed = false;
    let schedulerRemoved = false;
    let inspectionQueue: Queue<{ value: string }> | undefined;

    try {
      await worker.app.init();

      const testProcessor = worker.app.get(QueueTestProcessor);
      processor = testProcessor;
      queueEvents = new QueueEvents('maintenance', {
        connection: worker.queue.opts.connection,
      });
      await queueEvents.waitUntilReady();

      const activeJob = await worker.queue.add(
        'worker-graceful-shutdown-active',
        { value: 'active' },
        { jobId: `worker-active-${randomUUID()}` },
      );
      const queuedJobId = `worker-queued-${randomUUID()}`;
      await worker.queue.add(
        'worker-graceful-shutdown-queued',
        { value: 'queued' },
        { jobId: queuedJobId },
      );

      await testProcessor.waitForActiveJobStarted();
      await worker.queue.removeJobScheduler(TEST_SCHEDULER_ID);
      schedulerRemoved = true;

      appClosePromise = worker.app.close();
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
        connection: worker.queue.opts.connection,
      });
      await inspectionQueue.waitUntilReady();
      const queuedJob = await inspectionQueue.getJob(queuedJobId);

      expect(queuedJob).toBeDefined();
      await expect(queuedJob?.getState()).resolves.toBe('waiting');
      await queuedJob?.remove();
    } finally {
      processor?.releaseActiveJob();
      if (!schedulerRemoved) {
        await worker.queue.removeJobScheduler(TEST_SCHEDULER_ID);
      }
      await inspectionQueue?.close();
      await queueEvents?.close();
      if (!appClosed) {
        await (appClosePromise ?? worker.app.close());
      }
    }
  });

  it('сохраняет расписание после рестарта и не дублирует его на двух инстансах', async () => {
    const first = await createTestWorker();
    let second: TestWorker | undefined;
    let third: TestWorker | undefined;
    let schedulerInspectionQueue: Queue<{ value: string }> | undefined;
    let testError: unknown;
    let testFailed = false;
    let cleanupError: unknown;
    let cleanupFailed = false;
    const queueEvents = new QueueEvents('maintenance', {
      connection: first.queue.opts.connection,
    });

    try {
      await queueEvents.waitUntilReady();

      const firstCompletion = waitForCompletion(queueEvents);
      await first.app.init();
      await firstCompletion;

      expect(
        await first.queue.getJobScheduler(TEST_SCHEDULER_ID),
      ).toBeDefined();
      await first.app.close();

      // Проверяем состояние Redis до запуска любого сервиса, который может
      // повторно зарегистрировать расписание через upsertJobScheduler.
      schedulerInspectionQueue = new Queue('maintenance', {
        connection: first.queue.opts.connection,
      });
      await schedulerInspectionQueue.waitUntilReady();
      expect(
        await schedulerInspectionQueue.getJobScheduler(TEST_SCHEDULER_ID),
      ).toBeDefined();
      await schedulerInspectionQueue.close();
      schedulerInspectionQueue = undefined;

      second = await createTestWorker();
      third = await createTestWorker();
      const restartedCompletion = waitForCompletion(queueEvents);
      await Promise.all([second.app.init(), third.app.init()]);
      await restartedCompletion;

      const schedulers = await second.queue.getJobSchedulers(0, 100);
      expect(
        schedulers.filter(({ key }) => key === TEST_SCHEDULER_ID),
      ).toHaveLength(1);
    } catch (error) {
      testFailed = true;
      testError = error;
    } finally {
      const cleanupResults = await Promise.allSettled([
        queueEvents.close(),
        schedulerInspectionQueue?.close(),
        first.app.close(),
        second?.app.close(),
        third?.app.close(),
        second
          ? second.queue.removeJobScheduler(TEST_SCHEDULER_ID)
          : first.queue.removeJobScheduler(TEST_SCHEDULER_ID),
      ]);
      const rejectedCleanup = cleanupResults.find(
        ({ status }) => status === 'rejected',
      );

      if (rejectedCleanup?.status === 'rejected') {
        cleanupFailed = true;
        cleanupError = rejectedCleanup.reason;
      }
    }

    if (testFailed) {
      throw testError;
    }
    if (cleanupFailed) {
      throw cleanupError;
    }
  });
});
