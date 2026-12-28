import type { Request, Response } from 'express';
import { currentRequestId } from '../../infra/request-context.js';
import {
  REQUEST_ID_HEADER,
  requestIdMiddleware,
  resolveRequestId,
} from './request-id.middleware.js';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('resolveRequestId', () => {
  it('без заголовка генерирует UUID, каждый раз новый', () => {
    const first = resolveRequestId(undefined);

    expect(first).toMatch(UUID);
    expect(resolveRequestId(undefined)).not.toBe(first);
  });

  it('принимает безопасный id от клиента или прокси', () => {
    expect(resolveRequestId('nginx-abc_123.4')).toBe('nginx-abc_123.4');
  });

  it.for([
    ['пустая строка', ''],
    ['перенос строки (подделка записи в логе)', 'abc\n{"level":"error"}'],
    ['пробелы', 'a b'],
    ['длиннее 64 символов', 'a'.repeat(65)],
  ])('заменяет небезопасный id: %s', ([, incoming]) => {
    expect(resolveRequestId(incoming)).toMatch(UUID);
  });
});

describe('requestIdMiddleware', () => {
  it('отдаёт id в заголовке ответа и делает его доступным внутри запроса', () => {
    const req = {
      get: vi.fn().mockReturnValue('from-client'),
    } as unknown as Request;
    const setHeader = vi.fn();
    const res = { setHeader } as unknown as Response;
    let seenInside: string | undefined;

    requestIdMiddleware(req, res, () => {
      seenInside = currentRequestId();
    });

    expect(setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, 'from-client');
    expect(seenInside).toBe('from-client');
    expect(currentRequestId()).toBeUndefined();
  });
});
