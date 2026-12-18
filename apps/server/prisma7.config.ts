import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma CLI запускается без Nest и сам .env не читает.
// В CI файла .env нет: переменные приходят из окружения.
if (existsSync('.env')) process.loadEnvFile();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
  experimental: {
    // board_updates партиционирована и меняется только сырыми SQL-миграциями:
    // Prisma Migrate не умеет партиционирование и иначе может сломать таблицу.
    externalTables: true,
  },
  tables: {
    external: ['collab.board_updates'],
  },
});
