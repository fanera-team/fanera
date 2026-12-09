import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';
import type { Role } from '@fanera/contracts';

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

  findMember(workspaceId: string, userId: string) {
    return this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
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

  async addMember(
    tx: Prisma.TransactionClient,
    params: {
      workspaceId: string;
      actorId: string;
      userId: string;
      role: Role;
    },
  ) {
    return tx.workspaceMember.create({
      data: {
        workspaceId: params.workspaceId,
        userId: params.userId,
        role: params.role,
        invitedBy: params.actorId,
      },
      select: { role: true, user: { select: { id: true, name: true } } },
    });
  }

  async findOwnerIdByWorkspaceId(workspaceId: string): Promise<string | null> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { ownerId: true },
    });

    return workspace?.ownerId ?? null;
  }

  async updateRole(workspaceId: string, userId: string, role: Role) {
    const member = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });

    if (!member) return null;

    return this.prisma.workspaceMember.update({
      where: { workspaceId_userId: { workspaceId, userId } },
      data: { role },
      select: {
        role: true,
        user: { select: { id: true, name: true } },
      },
    });
  }
}
