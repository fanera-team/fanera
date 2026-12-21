import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { queueRegistry } from './queue.registry.js';
import { QueueErrorLoggerService } from './queue-error-logger.service.js';
import { queueConfig } from './queue.config.js';

// В очередь передаём только её имя и опции джоб. concurrency, limiter и
// правило дедупликации сюда не попадают: это настройки Worker и producer'ов.
const queueRegistrations = Object.entries(queueRegistry).map(
  ([name, definition]) => ({
    name,
    defaultJobOptions: definition.defaultJobOptions,
  }),
);

@Module({
  imports: [queueConfig, BullModule.registerQueue(...queueRegistrations)],
  // Чтобы фичи могли внедрять очереди через @InjectQueue, не регистрируя их
  // повторно, отдаём BullModule вместе с ним.
  providers: [QueueErrorLoggerService],
  exports: [BullModule],
})
export class QueueModule {}
