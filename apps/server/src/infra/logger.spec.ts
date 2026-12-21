import { createLogger } from './logger.js';
import { requestContext } from './request-context.js';

describe('createLogger: requestId в JSON-логах', () => {
  let output: string[];

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    output = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function lastRecord(): Record<string, unknown> {
    const line = output.at(-1);
    if (line === undefined) throw new Error('логгер ничего не записал');
    return JSON.parse(line) as Record<string, unknown>;
  }

  it('добавляет requestId текущего запроса, в том числе после await', async () => {
    const logger = createLogger();

    await requestContext.run({ requestId: 'req-1' }, async () => {
      await Promise.resolve();
      logger.log('board created', 'BoardsService');
    });

    expect(lastRecord()).toMatchObject({
      message: 'board created',
      context: 'BoardsService',
      requestId: 'req-1',
    });
  });

  it('вне запроса записывает лог без requestId', () => {
    createLogger().log('started');

    expect(lastRecord()).not.toHaveProperty('requestId');
  });

  it('сохраняет параметры вызова и маскирует секреты', () => {
    const logger = createLogger();

    requestContext.run({ requestId: 'req-2' }, () => {
      logger.log('login failed', { userId: 'u-1', password: 'secret-value' });
    });

    expect(lastRecord()).toMatchObject({
      requestId: 'req-2',
      userId: 'u-1',
      password: '[REDACTED]',
    });
    expect(output.join('')).not.toContain('secret-value');
  });
});
