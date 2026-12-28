import { EventEmitter } from 'node:events';
import { subscribeQueueErrors } from '../queue-error-logger.service.js';

describe('subscribeQueueErrors', () => {
  it('пишет в Nest Logger имя очереди и текст ошибки', () => {
    const queue = new EventEmitter();
    const error = vi.fn();

    subscribeQueueErrors(queue, { error }, 'ai');
    queue.emit('error', new Error('connection lost'));

    expect(error).toHaveBeenCalledWith('queue error', {
      queue: 'ai',
      err: 'connection lost',
    });
  });

  it('не передаёт в лог содержимое задачи', () => {
    const queue = new EventEmitter();
    const error = vi.fn();
    const jobWithSecretData = { data: { token: 'secret' } };

    subscribeQueueErrors(queue, { error }, 'notifications');
    queue.emit(
      'error',
      Object.assign(new Error('boom'), { job: jobWithSecretData }),
    );

    expect(error).toHaveBeenCalledWith('queue error', {
      queue: 'notifications',
      err: 'boom',
    });
  });
});
