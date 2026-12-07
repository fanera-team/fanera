import { uuidSchema } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errors, jwtVerify, SignJWT } from 'jose';
import type { Env } from '../../config/env.schema.js';

@Injectable()
export class AccessTokenService {
  private readonly secret: Uint8Array;
  private readonly ttlSeconds: number;

  constructor(config: ConfigService<Env, true>) {
    this.secret = new TextEncoder().encode(
      config.get('JWT_ACCESS_SECRET', { infer: true }),
    );
    this.ttlSeconds = config.get('JWT_ACCESS_TTL_SECONDS', { infer: true });
  }

  get expiresIn(): number {
    return this.ttlSeconds;
  }

  issue(userId: string): Promise<string> {
    uuidSchema.parse(userId);
    const now = Math.floor(Date.now() / 1000);

    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt(now)
      .setExpirationTime(now + this.ttlSeconds)
      .sign(this.secret);
  }

  async verify(token: string): Promise<string | null> {
    try {
      const { payload } = await jwtVerify(token, this.secret, {
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp'],
      });
      const { success, data: userId } = uuidSchema.safeParse(payload.sub);
      return success ? userId : null;
    } catch (error) {
      if (error instanceof errors.JOSEError) return null;
      throw error;
    }
  }
}
