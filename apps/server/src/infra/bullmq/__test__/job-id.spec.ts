import { buildJobId } from '../job-id.js';
import { queueRegistry } from '../queue.registry.js';

describe('buildJobId', () => {
  it.each([
    ['ai', 'request-1', 'ai-request-1'],
    ['images', 'file-1', 'img-file-1'],
    ['versions', 'board-1', 'bucket-1', 'ver-board-1-bucket-1'],
    ['board-copy', 'request-1', 'copy-request-1'],
    ['restore', 'request-1', 'restore-request-1'],
    ['notifications', 'notification-1', 'tg-notification-1'],
  ] as const)('строит jobId для %s', (queueName, ...parts) => {
    const expected = parts.at(-1);
    const identifiers = parts.slice(0, -1);

    expect(buildJobId(queueName, ...identifiers)).toBe(expected);
  });

  it.each(['', 'board:1'])('отклоняет невалидный сегмент %s', (segment) => {
    expect(() => buildJobId('ai', segment)).toThrow(
      'jobId segments must be non-empty and contain no colon',
    );
  });

  it('не использует jobId для компакции', () => {
    expect(queueRegistry.compaction.deduplication).toBe('bullmq-deduplication');
  });
});
