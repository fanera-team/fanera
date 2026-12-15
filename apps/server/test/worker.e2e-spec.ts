import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { Queue, QueueEvents } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { QueueTestModule } from './fixtures/queue-test.module.js';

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
});
