import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestContext = {
  requestId: string;
};

/**
 * Контекст текущего HTTP-запроса. Всё, что запущено внутри
 * requestContext.run(...), видит свой store даже после await, поэтому
 * requestId не нужно передавать аргументом через сервисы.
 */
export const requestContext = new AsyncLocalStorage<RequestContext>();

/** undefined — код выполняется вне HTTP-запроса (старт, воркер, сокеты). */
export function currentRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}
