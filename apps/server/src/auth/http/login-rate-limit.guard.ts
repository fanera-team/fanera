import { createHash } from 'node:crypto';
import {
  Injectable,
  HttpException,
  HttpStatus,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { RedisService } from '../../infra/redis/redis.service.js';

const MAX_ATTEMPTS = 5;
const WINDOW_SECONDS = 60;

@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const address = request.ip ?? request.socket.remoteAddress ?? 'unknown';
    const key = `auth:login:${createHash('sha256').update(address).digest('hex')}`;
    let result: { count: number; retryAfterSeconds: number };
    try {
      result = await this.redis.incrementWindow(key, WINDOW_SECONDS);
    } catch {
      // Rate limit работает в режиме fail-open при недоступном Redis.
      return true;
    }
    const { count, retryAfterSeconds } = result;
    if (count > MAX_ATTEMPTS) {
      context
        .switchToHttp()
        .getResponse<Response>()
        .setHeader('Retry-After', String(retryAfterSeconds));
      throw new HttpException('', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
