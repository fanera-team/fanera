import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Queue, QueueEvents } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { QueueTestModule } from './fixtures/queue-test.module.js';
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

  it('сохраняет расписание после рестарта и не дублирует его на двух инстансах', async () => {
    const first = await createTestWorker();
    let second: TestWorker | undefined;
    let third: TestWorker | undefined;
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

      second = await createTestWorker();
      third = await createTestWorker();
      const restartedCompletion = waitForCompletion(queueEvents);
      await Promise.all([second.app.init(), third.app.init()]);
      await restartedCompletion;

      const schedulers = await second.queue.getJobSchedulers(0, 100);
      expect(
        schedulers.filter(({ key }) => key === TEST_SCHEDULER_ID),
      ).toHaveLength(1);
    } finally {
      if (second) {
        await second.queue.removeJobScheduler(TEST_SCHEDULER_ID);
      } else {
        await first.queue.removeJobScheduler(TEST_SCHEDULER_ID);
      }

      await queueEvents.close();
      await Promise.all([
        first.app.close(),
        second?.app.close(),
        third?.app.close(),
      ]);
    }
  });
});
