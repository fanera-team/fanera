import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Env } from '../../config/env.schema.js';
import { errorMessage } from '../error-message.js';

export type ChannelListener = (message: string) => void;

/**
 * Подписки Redis. Соединение отдельное: после SUBSCRIBE обычные команды
 * по нему не отправить. Без Redis не падаем, подпишемся при подключении.
 */
@Injectable()
export class RedisSubscriberService
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(RedisSubscriberService.name);
  private readonly client: Redis;
  private readonly listeners = new Map<string, Set<ChannelListener>>();
  private isDownLogged = false;

  constructor(config: ConfigService<Env, true>) {
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), {
      lazyConnect: true,
      connectTimeout: 2000,
      commandTimeout: 2000,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      // Подписываемся заново сами, см. 'ready'
      autoResubscribe: false,
    });

    this.client.on('ready', () => {
      this.isDownLogged = false;
      void this.sendSubscribe([...this.listeners.keys()]);
    });

    // без обработчика 'error' процесс упадёт
    this.client.on('error', (error) => {
      if (this.isDownLogged) return;
      this.isDownLogged = true;
      this.logger.warn(`redis pub/sub is unavailable: ${errorMessage(error)}`);
    });

    this.client.on('message', (channel: string, message: string) => {
      for (const listener of this.listeners.get(channel) ?? []) {
        listener(message);
      }
    });
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect().catch(() => undefined);
  }

  async subscribe(channel: string, listener: ChannelListener): Promise<void> {
    let listeners = this.listeners.get(channel);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(channel, listeners);
    }
    listeners.add(listener);

    // Повторный SUBSCRIBE безвреден, зато второй слушатель тоже дождётся ответа
    await this.sendSubscribe([channel]);
  }

  async unsubscribe(channel: string, listener: ChannelListener): Promise<void> {
    const listeners = this.listeners.get(channel);
    if (!listeners?.delete(listener) || listeners.size > 0) return;

    this.listeners.delete(channel);
    if (this.client.status !== 'ready') return;
    await this.client.unsubscribe(channel).catch((error: unknown) => {
      this.logger.warn(`redis unsubscribe failed: ${errorMessage(error)}`);
    });
  }

  onApplicationShutdown(): void {
    this.client.disconnect();
  }

  private async sendSubscribe(channels: string[]): Promise<void> {
    // если соединения нет, подпишемся на 'ready'
    if (channels.length === 0 || this.client.status !== 'ready') return;

    await this.client.subscribe(...channels).catch((error: unknown) => {
      this.logger.warn(`redis subscribe failed: ${errorMessage(error)}`);
    });
  }
}
