import { z } from 'zod';

// Переменные окружения: проверяются при старте, новые — сюда и в .env.example
export const envSchema = z.object({
  // Порт каждой роли: у collab и worker он тоже есть — им нужны /health и /metrics
  API_PORT: z.coerce.number().positive().default(3001),
  COLLAB_PORT: z.coerce.number().positive().default(3002),
  WORKER_PORT: z.coerce.number().positive().default(3003),

  // Origin фронта для CORS; .origin убирает лишний "/" в конце, иначе CORS не совпадёт
  WEB_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .default('http://localhost:5173')
    .transform((value) => new URL(value).origin),

  // Origin самого API для запросов из встроенного Swagger UI.
  API_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .default('http://localhost:3001')
    .transform((value) => new URL(value).origin),

  // Число доверенных proxy-хопов до API: локально 0, за nginx обычно 1.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),

  // Postgres из docker-compose.yml; пример — в .env.example
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

  // Redis из docker-compose.yml; rediss — вариант с TLS
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),

  // Access JWT: секрет без значения по умолчанию, срок не больше 15 минут.
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .max(900)
    .default(900),
});

export type Env = z.infer<typeof envSchema>;
