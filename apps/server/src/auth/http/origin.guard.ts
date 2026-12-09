import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Env } from '../../config/env.schema.js';

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const origin = context.switchToHttp().getRequest<Request>().headers.origin;
    if (
      origin !== this.config.get('WEB_ORIGIN', { infer: true }) &&
      origin !== this.config.get('API_ORIGIN', { infer: true })
    ) {
      throw new ForbiddenException();
    }
    return true;
  }
}
