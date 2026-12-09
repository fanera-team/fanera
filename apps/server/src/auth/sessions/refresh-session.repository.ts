import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

@Injectable()
export class RefreshSessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tx: Prisma.TransactionClient | undefined,
    data: {
      userId: string;
      tokenHash: Uint8Array<ArrayBuffer>;
      expiresAt: Date;
    },
  ) {
    return (tx ?? this.prisma).refreshSession.create({ data });
  }

  findByHash(tokenHash: Uint8Array<ArrayBuffer>) {
    return this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      select: { userId: true, expiresAt: true, revokedAt: true },
    });
  }

  revokeByHash(tokenHash: Uint8Array<ArrayBuffer>) {
    return this.prisma.refreshSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
