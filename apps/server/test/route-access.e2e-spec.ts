import type { Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryModule, DiscoveryService, Reflector } from '@nestjs/core';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  RequireRole,
  type RoleRequirements,
} from '../src/access/require-role.decorator.js';
import { ApiModule } from '../src/app/api.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';

// БД и Redis не нужны: DiscoveryModule перечисляет контроллеры настоящего
// ApiModule, поэтому маршруты, добавленные позже, попадают в проверку сами.
const prisma = { ping: vi.fn<() => Promise<void>>() };
const redis = { ping: vi.fn<() => Promise<void>>() };

/** Параметр маршрута и scope, по которому PermissionGuard его проверяет. */
const PARAM_SCOPES = [
  { param: 'workspaceId', scope: 'workspace' },
  { param: 'boardId', scope: 'board' },
] as const;

function toPaths(value: unknown): string[] {
  if (value === undefined) return [''];

  const paths = Array.isArray(value) ? value : [value];

  return paths.map(String);
}

function joinPath(controllerPath: string, methodPath: string): string {
  return `/${controllerPath}/${methodPath}`.replace(/\/+/g, '/');
}

/** `:workspaceId`, `:workspaceId?` и `{workspaceId}` — один и тот же параметр. */
function routeHasParam(route: string, param: string): boolean {
  return route.split('/').some((segment) => {
    if (!segment.startsWith(':') && !segment.startsWith('{')) return false;

    return segment.replace(/^[:{]/, '').replace(/[}?]$/, '') === param;
  });
}

describe('Требования ролей на маршрутах (e2e)', () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    prisma.ping.mockResolvedValue(undefined);
    redis.ping.mockResolvedValue(undefined);

    moduleRef = await Test.createTestingModule({
      imports: [DiscoveryModule, ApiModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  // Р-82: роль на ресурс из маршрута объявляем только через @RequireRole,
  // сервис её не дублирует. Забытый декоратор — дыра, пропущенный параметр —
  // 422 на каждом запросе, поэтому проверяем обе стороны инварианта.
  it('каждый параметр маршрута защищён своим @RequireRole, и наоборот', () => {
    const discovery = moduleRef.get(DiscoveryService);
    const reflector = moduleRef.get(Reflector);
    const violations: string[] = [];
    let protectedRoutes = 0;

    for (const wrapper of discovery.getControllers()) {
      const controller = wrapper.metatype as Type<unknown> | undefined;
      if (controller === undefined) continue;

      const controllerPaths = toPaths(
        Reflect.getMetadata(PATH_METADATA, controller),
      );
      const prototype = controller.prototype as Record<string, unknown>;

      for (const methodName of Object.getOwnPropertyNames(prototype)) {
        const handler = prototype[methodName];

        // Только методы, которые Nest зарегистрировал как маршрут.
        if (methodName === 'constructor' || typeof handler !== 'function') {
          continue;
        }
        if (Reflect.getMetadata(METHOD_METADATA, handler) === undefined) {
          continue;
        }

        const methodPaths = toPaths(
          Reflect.getMetadata(PATH_METADATA, handler),
        );
        const requirements =
          reflector.getAllAndMerge<RoleRequirements>(RequireRole, [
            controller,
            handler,
          ]) ?? {};
        const routes = controllerPaths.flatMap((controllerPath) =>
          methodPaths.map((methodPath) => joinPath(controllerPath, methodPath)),
        );

        for (const route of routes) {
          const routeParams = PARAM_SCOPES.filter(({ param }) =>
            routeHasParam(route, param),
          );
          if (routeParams.length > 0) protectedRoutes += 1;

          for (const { param, scope } of PARAM_SCOPES) {
            const hasParam = routeParams.some((entry) => entry.param === param);
            const hasRequirement = requirements[scope] !== undefined;
            const method = `${controller.name}.${methodName}`;

            if (hasParam && !hasRequirement) {
              violations.push(
                `${method}: маршрут ${route} содержит :${param}, но нет @RequireRole({ ${scope}: … })`,
              );
            }
            if (!hasParam && hasRequirement) {
              violations.push(
                `${method}: @RequireRole({ ${scope}: … }) на маршруте ${route}, но параметра :${param} нет — guard вернёт 422`,
              );
            }
          }
        }
      }
    }

    // Если Discovery перестанет видеть контроллеры, пустой список нарушений
    // дал бы ложно-зелёный тест — поэтому требуем хотя бы один маршрут с ролью.
    expect(protectedRoutes).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });
});
