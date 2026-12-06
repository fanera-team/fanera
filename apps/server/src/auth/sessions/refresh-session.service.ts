import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { RefreshSessionRepository } from './refresh-session.repository.js';

export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function tokenHash(token: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(createHash('sha256').update(token).digest());
}

@Injectable()
export class RefreshSessionService {
  constructor(private readonly sessions: RefreshSessionRepository) {}

  async issue(userId: string, tx?: Prisma.TransactionClient): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.sessions.create(tx, {
      userId,
      tokenHash: tokenHash(token),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });
    return token;
  }

  async findUserId(token: string): Promise<string | null> {
    if (!REFRESH_TOKEN_PATTERN.test(token)) return null;
    const session = await this.sessions.findByHash(tokenHash(token));
    if (
      session === null ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date()
    ) {
      return null;
    }
    return session.userId;
  }

  async revoke(token: string): Promise<void> {
    if (!REFRESH_TOKEN_PATTERN.test(token)) return;
    await this.sessions.revokeByHash(tokenHash(token));
  }
}
