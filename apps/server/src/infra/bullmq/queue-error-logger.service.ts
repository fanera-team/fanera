import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { errorMessage } from '../error-message.js';
import { queueRegistry, type QueueName } from './queue.registry.js';

interface QueueErrorSource {
  on(event: 'error', listener: (error: unknown) => void): unknown;
}

interface ErrorLogger {
  error(message: string, params: Record<string, unknown>): void;
}

/**
 * Без обработчика `error` BullMQ логирует ошибки сам через console.error,
 * мимо Nest Logger (в проде это не JSON). Подписываемся один раз на каждую
 * очередь из реестра. `job.data` и прочие данные задач в лог не попадают.
 */
export function subscribeQueueErrors(
  queue: QueueErrorSource,
  logger: ErrorLogger,
  queueName: QueueName,
): void {
  queue.on('error', (error) => {
    logger.error('queue error', { queue: queueName, err: errorMessage(error) });
  });
}

@Injectable()
export class QueueErrorLoggerService implements OnModuleInit {
  private readonly logger = new Logger(QueueErrorLoggerService.name);

  constructor(private readonly moduleRef: ModuleRef) {}

  onModuleInit(): void {
    for (const name of Object.keys(queueRegistry) as QueueName[]) {
      // Провайдеры очередей регистрирует BullModule, а сервис живёт в QueueModule.
      // С Nest 12 ModuleRef.get по умолчанию ищет только в текущем модуле (strict: true),
      // поэтому явно разрешаем поиск в импортированных модулях.
      // Провайдеры очередей регистрирует BullModule, а сервис живёт в QueueModule.
      // С Nest 12 ModuleRef.get по умолчанию ищет только в текущем модуле (strict: true),
      // поэтому явно разрешаем поиск в импортированных модулях.
      const queue = this.moduleRef.get<Queue>(getQueueToken(name));
      subscribeQueueErrors(queue, this.logger, name);
    }
  }
}
