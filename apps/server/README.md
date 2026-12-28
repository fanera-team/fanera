# server

API Fanera на NestJS 12 (ESM, Express, Zod, Vitest).

## Запуск

Из корня репозитория:

```bash
docker compose up -d --wait                   # Postgres и Redis, ждёт healthcheck
cp apps/server/.env.example apps/server/.env
pnpm --filter server db:migrate:deploy        # таблицы
pnpm --filter server db:seed                  # тестовые данные
pnpm dev:server
```

После запуска:

- healthcheck API — http://localhost:3001/health;
- healthcheck collab — http://localhost:3002/health;
- Swagger UI — http://localhost:3001/api/docs;
- OpenAPI JSON — http://localhost:3001/api/docs/openapi.json;
- метрики Prometheus — http://localhost:3001/metrics (`/api` на них не распространяется; пока это заглушка: адрес есть, серий нет).

`/health` и `/metrics` есть у всех трёх ролей и живут вне `/api`: их дёргают docker и Prometheus, а не браузер.

Сервер стартует и без Postgres/Redis (в лог пишет предупреждение), но `/health` тогда отвечает `503` и показывает, что недоступно.

Проверки: `pnpm lint`, `pnpm typecheck`, `pnpm test` (unit), `pnpm test:e2e` (e2e запускаются отдельно).

За одним nginx установи `TRUST_PROXY_HOPS=1`, чтобы лимит входа использовал адрес клиента из `X-Forwarded-For`. Локально оставь `0`.
Отладка: `pnpm start:debug`, затем в VS Code — «Attach to Node Process».

### E2E и testcontainers

E2E не требуют Postgres из `docker compose`: [testcontainers](https://node.testcontainers.org/) сам поднимает `postgres:18-alpine`, накатывает миграции и удаляет контейнер после прогона. Нужен только запущенный Docker (Docker Desktop, OrbStack или Docker Engine) и Node.js 22.22+.

```bash
pnpm --filter server test:e2e
```

Что происходит:

1. `test/global-setup.ts` стартует контейнер с базой `fanera_test`; порт выбирается случайно, поэтому локальный Postgres на 5432 не мешает.
2. `prisma migrate deploy` накатывает в контейнер те же миграции, что поедут в прод.
3. `test/setup-e2e.ts` выставляет `DATABASE_URL` из контейнера; тесты подключаются к нему.
4. После прогона контейнер останавливается и удаляется, данные не сохраняются.

`apps/server/.env` для e2e не нужен: обязательные переменные задают `vitest.config.e2e.ts` и контейнер. `TEST_DATABASE_URL` больше не используется.

E2E-тесты, которым нужен настоящий Redis (`test/redis-counter.e2e-spec.ts` и тесты BullMQ `test/worker.e2e-spec.ts`), ходят в него напрямую. В CI для них поднят service `redis`; локально для полного прогона подними Redis:

```bash
docker compose up -d --wait redis
pnpm --filter server test:e2e
```

Без Redis эти тесты упадут, остальные e2e пройдут. `pnpm test` — unit-тесты, Redis и контейнер не поднимает.

Если Docker не запущен, e2e упадут с ошибкой подключения к Docker. На Windows проверь, что Docker Desktop запущен; при `permission denied ... npipe` перезапусти Docker Desktop. Первый прогон дольше: скачиваются образы Postgres и testcontainers. Посмотреть оставшиеся контейнеры можно командой `docker ps --filter label=org.testcontainers=true`.

### Три роли

Один код, три процесса ([architecture §2](../../docs/system-design/architecture/README.md#2-один-код--три-роли-запуска-модульный-монолит)): роль выбирается точкой входа.

```bash
pnpm --filter server dev:api      # REST и Swagger (3001)
pnpm --filter server dev:collab   # WebSocket-шлюз /collab (3002)
pnpm --filter server dev:worker   # воркер BullMQ (пока без боевых процессоров; /health и /metrics)
```

`dev` запускает `dev:api` и `dev:collab` параллельно: для разработки нужны и REST, и WebSocket. `worker` запускается отдельно, пока у него нет фоновых задач. `deleteOutDir` в `nest-cli.json` выключен: оба watcher'а пишут в общий `dist`, и удаление каталога при старте одного удаляло бы уже собранный выход другого. В проде образ один, а роль задаёт команда запуска — `node dist/main.api.js`, `node dist/main.collab.js`, `node dist/main.worker.js`.

### Docker-образ

Один образ содержит все три роли: код собирается один раз, роль выбирается командой запуска. Сборка из корня репозитория:

```bash
docker build -t fanera-server:dev .
```

Перед запуском подними инфраструктуру и дождись healthcheck:

```bash
docker compose up -d --wait
```

Контейнер должен быть в сети compose, иначе имена `postgres` и `redis` не разрешатся. Пример для api (по умолчанию `CMD` в образе запускает именно его):

```bash
docker run --rm --network fanera_default \
  -e DATABASE_URL=postgresql://fanera:fanera@postgres:5432/fanera \
  -e REDIS_URL=redis://redis:6379 \
  -p 3001:3001 fanera-server:dev
```

| Роль   | Команда запуска                                   | Порт |
| ------ | ------------------------------------------------- | ---- |
| api    | `fanera-server:dev` (или `node dist/main.api.js`) | 3001 |
| collab | `fanera-server:dev node dist/main.collab.js`      | 3002 |
| worker | `fanera-server:dev node dist/main.worker.js`      | 3003 |

Для collab и worker повтори `docker run`, заменив entry point и `-p` на порт из таблицы. `/health` есть у всех трёх ролей и не попадает под префикс `/api`: `http://localhost:<порт>/health`.

В образ не попадают `.env`, `devDependencies` и исходники: переменные передаются через окружение (`-e` или `env_file` в compose), а в runtime лежат `dist`, production-зависимости и `package.json`. Внутри образа `NODE_ENV=production`, процесс работает от пользователя `node`.

Миграции в runtime-образ не входят: `prisma` — devDependency. `prisma migrate deploy` запускается отдельно (T3-03), не из этого контейнера.

## Как устроено

- `src/main.api.ts`, `src/main.collab.ts`, `src/main.worker.ts` — точки входа трёх ролей. Всё общее — в `src/bootstrap.ts` (`startEntryPoint`): логгер, shutdown hooks, порт из конфига, одна строка в лог.
- `src/app/*.module.ts` — корневой модуль роли: `ApiModule` подключает фичи, `CollabAppModule` — ядро и фичу `src/collab`, `WorkerModule` — ядро и инфраструктуру BullMQ.
- `src/core/core.module.ts` — общая часть всех ролей: конфиг из Zod, `/health`, `/metrics`.
- `src/configure-app.ts` — всё, что настраивается на уровне приложения: префикс `/api`, helmet, CORS, глобальная валидация и Swagger. Его же вызывают e2e-тесты, поэтому новые глобальные настройки добавляются сюда, а не в точку входа.
- `src/config/env.schema.ts` — Zod-схема переменных окружения. Проверяется при старте: с некорректным `.env` ни одна роль не запустится и напишет, что не так.
- `src/common/` — сквозные вещи, не принадлежащие фичам: `filters/` (ошибки HTTP → `Problem`), `pipes/` (Zod-валидация входных данных) и `openapi/` (общая настройка и декораторы Swagger).
- `src/infra/` — подключения к внешним сервисам: `prisma/` (`PrismaService`, Postgres через Prisma), `redis/` (`ioredis`: `RedisService` — команды, `RedisSubscriberService` — отдельное соединение для Pub/Sub, нужно только collab), `bullmq/` (общий Redis-коннект, реестр очередей и правила jobId; процессоры подключаются только в worker-роли), `metrics/` (`/metrics`: пока заглушка, prom-client подключим в T3-05), `logger.ts` (JSON при `NODE_ENV=production`, текст локально; секреты маскируются).
- `prisma/` — схема БД (`schema.prisma`), миграции и seed. `prisma7.config.ts` — настройки Prisma CLI.
- `src/generated/prisma/` — сгенерированный клиент Prisma, в git не хранится.
- `src/collab/` — WebSocket-шлюз и документы досок. `BoardDocumentsService` держит `Y.Doc` открытых досок, `DocumentLoader` собирает документ из БД. Загрузчик и репозиторий лежат в `CollabStorageModule`: worker импортирует его, а не `CollabModule` со шлюзом. Документ читаем только через `DocumentLoader` (Р-34).
- `src/health/` — `GET /health`: пингует Postgres и Redis с таймаутом 2 с; `200` — всё доступно, `503` — нет.

### BullMQ

- Очереди и их политики перечислены в `src/infra/bullmq/queue.registry.ts`. Имя очереди — ключ реестра; там же лежат `defaultJobOptions`, `concurrency`, `limiter`, правило дедупликации и префикс `jobId`. `QueueModule` регистрирует очереди и экспортирует `BullModule` для `@InjectQueue`. `removeOnFail` пока общая временная заглушка для всех очередей — пересмотрите её, когда появится процессор или продюсер очереди (см. [redis.md](../../docs/system-design/database/redis.md#queue-bullmq)).
- Процессоры (`@Processor` + `WorkerHost`) подключаются только в модулях, которые импортирует `WorkerModule`. Роль `api` может ставить задачи через очередь, но не должна запускать процессоры.
- Ошибки очередей (`queue.on('error')`) для всех очередей из реестра логирует `QueueErrorLoggerService` из `QueueModule` через Nest `Logger`; в лог попадают имя очереди и текст ошибки, без `job.data`.
- Процессор сам логирует ошибки обработки задач через `@OnWorkerEvent('failed')` и `@OnWorkerEvent('error')` в Nest `Logger`, без `job.data`. В `failed` помните, что `job` может быть `undefined` (ошибка без привязки к задаче). Когда процессоров станет больше одного, вынесите подписки в общий базовый класс в `src/infra/bullmq/`.
- `jobId` собирает `buildJobId`: части разделяются дефисом, двоеточие запрещено. Для `compaction` используется `deduplication`, для `maintenance` — id Job Scheduler. Не задавайте фиксированный `jobId` в шаблоне расписания: у каждой созданной задачи должен быть свой id.
- Периодические задачи — Job Scheduler BullMQ 6 (`upsertJobScheduler`), а не старый repeatable API. У расписания стабильный id; его регистрация при старте worker идемпотентна. E2E проверяет, что расписание переживает рестарт и не дублируется на двух инстансах, а graceful shutdown дожидается активной задачи. Отдельный процесс `QueueScheduler` не нужен. Боевые расписания появятся вместе с реальными maintenance-обработчиками.

## База данных (Prisma)

ORM — Prisma 7, почему — в [ADR 0001](../../docs/adr/0001-orm.md). Таблицы описаны в `prisma/schema.prisma` по модели данных из [core.dbml](../../docs/system-design/database/core.dbml).

| Команда (из `apps/server`) | Что делает                                                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm db:migrate`          | изменил `schema.prisma` → создаёт миграцию (SQL-файл в `prisma/migrations/`) и применяет её к локальной базе                                              |
| `pnpm db:migrate:deploy`   | обновляет клиент и применяет готовые миграции, ничего не создавая (после `git pull`, на сервере)                                                          |
| `pnpm db:seed`             | заполняет базу тестовыми данными (`prisma/seed.ts`), можно запускать повторно                                                                             |
| `pnpm db:generate`         | пересоздаёт клиент в `src/generated/prisma` (сам запускается после `pnpm install` и в `db:migrate` / `db:migrate:deploy`; руками — если клиент потерялся) |

Правила:

- схема БД меняется **только через миграции**: правим `schema.prisma`, запускаем `pnpm db:migrate --name что_поменяли`, SQL-файл коммитим вместе с кодом;
- уже смёрженные миграции не редактируем — исправление делаем новой миграцией;
- к БД обращаемся только из сервисов и репозиториев через `PrismaService`, не из контроллеров;
- сырой SQL (`$queryRaw`) — только с параметрами через шаблонную строку, никогда не склеивать строки (SQL-инъекция).

e2e-тесты поднимают отдельный Postgres в контейнере через testcontainers, создают в нём базу `fanera_test` и сами накатывают миграции (`test/global-setup.ts`).

## Как добавлять код

Новая фича — отдельный модуль в своей папке (`src/boards/`, `src/users/`...):

```bash
pnpm nest g resource boards
```

Генератор создаёт DTO-классы под `class-validator` — замените их на Zod-схемы:

```ts
const createBoardSchema = z.strictObject({ title: z.string().min(1) });

@Post()
create(@Body({ schema: createBoardSchema }) dto: z.infer<typeof createBoardSchema>) {}
```

Новая переменная окружения → `src/config/env.schema.ts` и `.env.example`,
читать через `config.get('NAME', { infer: true })`.
