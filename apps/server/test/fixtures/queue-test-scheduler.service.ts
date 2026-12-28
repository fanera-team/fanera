import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';

export const TEST_SCHEDULER_ID = 'worker-test-scheduler';

/** Регистрирует короткое расписание только в тестовом модуле. */
@Injectable()
export class QueueTestSchedulerService implements OnApplicationBootstrap {
  constructor(
    @InjectQueue('maintenance')
    private readonly queue: Queue<{ value: string }>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      TEST_SCHEDULER_ID,
      { every: 500 },
      {
        name: 'worker-scheduler-test',
        data: { value: 'scheduled' },
        opts: { removeOnComplete: true },
      },
    );
  }
}
