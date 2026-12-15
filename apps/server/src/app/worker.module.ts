import { Module } from '@nestjs/common';
import { CoreModule } from '../core/core.module.js';
import { QueueModule } from '../infra/bullmq/queue.module.js';

/**
 * Роль worker: процессоры очередей (BullMQ). Пока подключает ядро и
 * инфраструктуру очередей; процессоры для ИИ, картинок, компакции и
 * уведомлений появятся здесь.
 */
@Module({
  imports: [CoreModule, QueueModule],
})
export class WorkerModule {}
