import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

// Перед e2e поднимаем Postgres в контейнере и накатываем миграции (один раз на весь прогон)
export default async function setup(
  project: TestProject,
): Promise<() => Promise<void>> {
  // запускаем настоящий PostgreSQL в Docker-контейнере для тестов
  const postgres = await new PostgreSqlContainer('postgres:18-alpine')
    // имя БД
    .withDatabase('fanera_test')
    .start();
  // testcontainers публикует 5432 на случайный свободный порт хоста,
  // поэтому локальный Postgres на 5432 не конфликтует с тестовым.
  // getConnectionUri() уже содержит этот случайный порт.
  const uri = postgres.getConnectionUri();

  try {
    // запускаем миграции
    execFileSync(
      process.execPath,
      [
        join(import.meta.dirname, '../node_modules/prisma/build/index.js'),
        'migrate',
        'deploy',
      ],
      {
        cwd: import.meta.dirname + '/..',
        env: { ...process.env, DATABASE_URL: uri },
        stdio: 'inherit',
      },
    );

    // Передаём URL только после успешных миграций
    // globalSetup работает в главном процессе, тесты — в worker'ах (отдельных процессах).
    // Обычная переменная модуля через эту границу не переедет,
    // поэтому URL передаётся через provide/inject — это документированный способ Vitest.
    project.provide('databaseUrl', uri);
  } catch (error) {
    // Если миграции упали — контейнер останавливается
    await postgres.stop();

    throw new Error('Ошибка при подготовке тестовой БД', { cause: error });
  }

  // После завершения тестов Vitest вызывает эту функцию, и контейнер останавливается
  return async () => {
    await postgres.stop();
  };
}
