import { Module } from '@nestjs/common';
import { CoreModule } from '../core/core.module.js';
import { QueueModule } from '../infra/bullmq/queue.module.js';

/**
 * Роль worker: процессоры очередей (BullMQ). Пока подключает только ядро.
 * Появится здесь: processors для ИИ, картинок, компакции и уведомлений.
 */
@Module({
  imports: [CoreModule, QueueModule],
})
export class WorkerModule {}
