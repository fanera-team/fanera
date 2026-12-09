import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';

@Injectable()
export class WorkspacesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByUserId(userId: string) {
    return this.prisma.workspaceMember.findMany({
      where: { userId, workspace: { deletedAt: null } },
      select: {
        role: true,
        workspace: { select: { id: true, name: true, createdAt: true } },
      },
      orderBy: [{ workspace: { createdAt: 'desc' } }, { workspaceId: 'desc' }],
    });
  }

  findMembersByWorkspaceId(workspaceId: string) {
    return this.prisma.workspaceMember.findMany({
      where: { workspaceId, workspace: { deletedAt: null } },
      select: {
        userId: true,
        user: {
          select: {
            id: true,
            name: true,
            // это поле описано в зод схеме, но его нет в модели User
            // avatarUrl: true,
          },
        },
        role: true,
      },
      orderBy: [{ joinedAt: 'desc' }, { userId: 'desc' }],
    });
  }

  async create(
    tx: Prisma.TransactionClient,
    params: { name: string; ownerId: string },
  ) {
    const workspace = await tx.workspace.create({
      data: {
        name: params.name,
        ownerId: params.ownerId,
      },
    });

    const membership = await tx.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: params.ownerId,
        role: 'owner',
      },
    });

    return { workspace, membership };
  }
}
