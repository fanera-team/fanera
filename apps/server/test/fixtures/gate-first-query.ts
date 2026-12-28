import type { Prisma } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/infra/prisma/prisma.service.js';

/**
 * Проксирует PrismaService так, чтобы транзакция загрузчика остановилась
 * после первого запроса к boardDocument/boardUpdate. Это позволяет
 * детерминированно закоммитить компакцию между двумя SELECT.
 */
export function gateFirstQuery(
  prisma: PrismaService,
  onFirstQueryDone: () => void,
  waitAfterFirstQuery: Promise<void>,
): PrismaService {
  let queryCount = 0;

  const interceptDelegate = (delegate: object) =>
    new Proxy(delegate, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        if (typeof value !== 'function') {
          return value;
        }
        return async (...args: unknown[]) => {
          const result: unknown = await Reflect.apply(value, target, args);
          if (++queryCount === 1) {
            onFirstQueryDone();
            await waitAfterFirstQuery;
          }
          return result;
        };
      },
    });

  const interceptTransaction = (tx: Prisma.TransactionClient) =>
    new Proxy(tx, {
      get(target, property, receiver) {
        if (property === 'boardDocument' || property === 'boardUpdate') {
          const delegate: unknown = Reflect.get(target, property, receiver);
          if (typeof delegate === 'object' && delegate !== null) {
            return interceptDelegate(delegate);
          }
        }
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

  return new Proxy(prisma, {
    get(target, property, receiver) {
      if (property === '$transaction') {
        return (
          callback: (tx: Prisma.TransactionClient) => Promise<unknown>,
          options?: {
            isolationLevel?: Prisma.TransactionIsolationLevel;
            maxWait?: number;
            timeout?: number;
          },
        ) =>
          target.$transaction(
            (tx) => callback(interceptTransaction(tx)),
            options,
          );
      }

      const value = Reflect.get(target, property, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as PrismaService;
}
