import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup-e2e.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // Переменные процесса важнее .env — тесты не зависят от локальных настроек.
    // DATABASE_URL выставляет setup-e2e.ts из контейнера testcontainers;
    // REDIS_URL нужен тесту настоящего счётчика, остальные тесты подменяют Redis.
    env: {
      WEB_ORIGIN: 'http://localhost:5173',
      API_ORIGIN: 'http://localhost:3001',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'test-only-access-jwt-secret-with-32-chars',
    },
  },
});
