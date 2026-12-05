import { Injectable } from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service.js';

@Injectable()
export class RefreshSessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: {
    userId: string;
    tokenHash: Uint8Array<ArrayBuffer>;
    expiresAt: Date;
  }) {
    return this.prisma.refreshSession.create({ data });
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
