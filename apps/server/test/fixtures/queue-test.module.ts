import { Module } from '@nestjs/common';
import { CoreModule } from '../../src/core/core.module.js';
import { QueueModule } from '../../src/infra/bullmq/queue.module.js';
import { QueueTestProcessor } from './queue-test.processor.js';
import { QueueTestSchedulerService } from './queue-test-scheduler.service.js';

/** Изолированный тестовый модуль: процессор не подключается в WorkerModule. */
@Module({
  imports: [CoreModule, QueueModule],
  providers: [QueueTestProcessor, QueueTestSchedulerService],
})
export class QueueTestModule {}
