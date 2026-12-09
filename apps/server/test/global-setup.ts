import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { testDatabaseUrl } from './test-database-url.js';

// Перед e2e накатываем миграции на тестовую базу (один раз на весь прогон)
export default function setup(): void {
  execFileSync(
    process.execPath,
    [
      join(import.meta.dirname, '../node_modules/prisma/build/index.js'),
      'migrate',
      'deploy',
    ],
    {
      cwd: import.meta.dirname + '/..',
      env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
      stdio: 'inherit',
    },
  );
}
