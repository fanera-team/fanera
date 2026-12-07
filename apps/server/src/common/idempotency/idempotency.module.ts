import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module.js';
import { IdempotencyRepository } from './idempotency.repository.js';
import { IdempotencyService } from './idempotency.service.js';

/**
 * Общий механизм идемпотентности (Р-38).
 * Фичи импортируют модуль, а не регистрируют его провайдеры у себя.
 */
@Module({
  imports: [PrismaModule],
  providers: [IdempotencyRepository, IdempotencyService],
  exports: [IdempotencyService],
})
export class IdempotencyModule {}
