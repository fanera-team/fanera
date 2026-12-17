# Fanera

Monorepo на базе pnpm workspaces.

## Как запустить проект

Путь от чистого клона до работающего фронта и API. Подробности по серверу — в [apps/server/README.md](apps/server/README.md), по архитектуре — в [docs/system-design/onboarding.md](docs/system-design/onboarding.md).

### Что понадобится

- **Node.js 22** — версия указана в [.nvmrc](.nvmrc); используй `nvm use` или `fnm use`.
- **pnpm** — версия из `packageManager` в [package.json](package.json); проще всего включить через `corepack enable`.
- **Docker** — Docker Desktop, OrbStack или Docker Engine с Docker Compose v2.
- Свободные порты: `5173` (фронт), `3001` (API), `5432` (Postgres), `6379` (Redis), `8333` (S3).

Проверь окружение:

```bash
node -v            # v22.x
pnpm -v            # 12.x
docker compose version
```

### Первый запуск

Ориентир — 15 минут. На медленной сети первый запуск может быть дольше: скачиваются образы, в том числе SeaweedFS (~300 МБ).

#### 1. Установи зависимости

```bash
git clone https://github.com/fanera-team/fanera.git
cd fanera
pnpm install
```

#### 2. Подними инфраструктуру

```bash
docker compose up -d --wait
```

Compose поднимет Postgres, Redis и S3 (SeaweedFS) и дождётся их healthcheck. Проверить, что все живы:

```bash
docker compose ps
```

У всех трёх сервисов должно быть `healthy`.

#### 3. Создай `.env` для сервера

```bash
cp apps/server/.env.example apps/server/.env
```

Корневой `.env` не обязателен: в [docker-compose.yml](docker-compose.yml) есть значения по умолчанию. Он нужен, только если меняешь порты или креды.

Важно: это **два разных файла**. Корневой `.env` читает Docker Compose, а `apps/server/.env` — Nest и Prisma. Если меняешь пароль или порт Postgres, поправь оба файла, иначе приложение будет ходить не в тот контейнер.

#### 4. Примени миграции и заполни тестовыми данными

```bash
pnpm --filter server db:migrate:deploy
pnpm --filter server db:seed
```

`db:seed` можно запускать повторно — он идемпотентен.

#### 5. Запусти фронт и бэк

```bash
pnpm dev
```

`pnpm dev` запускает фронт, API и collab-шлюз параллельно. Если так удобнее, открой два терминала:

```bash
pnpm dev:web       # только фронт
pnpm dev:server    # API + collab-шлюз
```

#### 6. Открой приложение

- фронт — http://localhost:5173
- API health — http://localhost:3001/health
- Swagger — http://localhost:3001/api/docs

Открывай именно `localhost`, а не `127.0.0.1`: `WEB_ORIGIN` в `apps/server/.env` по умолчанию — `http://localhost:5173`, и CORS сравнивает origin строками.

### Проверка, что всё работает

| Что     | Где                            | Ожидаемо                                                     |
| ------- | ------------------------------ | ------------------------------------------------------------ |
| Фронт   | http://localhost:5173          | открывается страница приложения                              |
| API     | http://localhost:3001/health   | `200`, `"status": "ok"`, `"postgres": "up"`, `"redis": "up"` |
| Collab  | http://localhost:3002/health   | `200`, `"status": "ok"`, `"postgres": "up"`, `"redis": "up"` |
| Swagger | http://localhost:3001/api/docs | список эндпоинтов                                            |
| S3      | команда ниже                   | в списке есть бакет `fanera`                                 |

Проверка S3 без установки AWS CLI:

```bash
docker compose exec seaweedfs sh -c 'echo "s3.bucket.list" | weed shell -master=127.0.0.1:9333'
```

Если открыть http://localhost:8333 в браузере, вернётся `403 AccessDenied` — это нормально: S3 включён с авторизацией и ждёт подписанный запрос. Для проверки «глазами» используй `weed shell` или filer UI на `8888`, если раскомментировал его порт в compose.

### Остановка и сброс

```bash
docker compose down        # остановить, данные сохранить
docker compose down -v     # остановить и удалить данные: БД и файлы S3
```

### Если что-то не так

- **`failed to connect to the docker API`** — Docker не запущен. Запусти Docker Desktop/OrbStack и проверь `docker info`.
- **`port is already allocated`** — порт занят. Освободи его или поменяй в корневом `.env` и в `apps/server/.env`. Для Postgres это `POSTGRES_PORT` и `DATABASE_URL`.
- **Сервер не стартует, Zod пишет про `DATABASE_URL`** — нет `apps/server/.env`. Вернись к шагу 3.
- **`/health` отвечает `503`** — Postgres или Redis не готовы. Проверь `docker compose ps` и `docker compose logs postgres redis`.
- **Фронт открылся на `5174`, API ругается на CORS** — порт `5173` занят, Vite взял следующий. Освободи `5173` или поправь `WEB_ORIGIN` в `apps/server/.env`.
- **S3-бакета нет** — проверь `docker compose logs seaweedfs`. Если запускаешь `server -filer -s3` вместо `mini`, создай бакет вручную: `weed shell` → `s3.bucket.create -name fanera`.
- **Хочу начать с чистого листа** — `docker compose down -v`, удали `apps/server/.env` и повтори шаги 2–5.

### Проверки

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

Подробности по БД, миграциям и seed — в [apps/server/README.md](apps/server/README.md#база-данных-prisma).

### Дальше

- [docs/system-design/onboarding.md](docs/system-design/onboarding.md) — сущности, роли и сценарии проекта.
- [docs/system-design/architecture/README.md](docs/system-design/architecture/README.md) — модули и три роли запуска.

## Структура

- `apps/web` — фронтенд: React + Vite (TypeScript, Tailwind)
- `apps/server` — API: NestJS 12 (ESM, Express, Zod, Vitest) — подробности в [apps/server/README.md](apps/server/README.md)
- `packages/*` — общий код фронта и бэка: `@fanera/contracts` (Zod-схемы и типы REST-контрактов), `@fanera/i18n` (переводы)
- `docs/system-design` — system design проекта: требования, архитектура (C4), API, модель данных, sequence-диаграммы, решения — начать с [docs/system-design/onboarding.md](docs/system-design/onboarding.md)
