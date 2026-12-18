import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Env } from '../../config/env.schema.js';

export const queueConfig = BullModule.forRootAsync({
  // Делаем ConfigModule доступным
  imports: [ConfigModule],
  // Указываем, какие зависимости внедрять в фабрику
  inject: [ConfigService],
  // тип в дженерике для подсказок по ключам
  useFactory: (config: ConfigService<Env, true>) => ({
    connection: {
      url: config.getOrThrow('REDIS_URL', { infer: true }),
    },
  }),
});
