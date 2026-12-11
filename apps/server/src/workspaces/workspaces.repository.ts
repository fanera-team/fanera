import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';
import type { Role } from '@fanera/contracts';

type AddMemberParams = {
  workspaceId: string;
  actorId: string;
  userId: string;
  role: Role;
  limit: number;
};

type AddMemberResult =
  | {
      status: 'created';
      member: { role: Role; user: { id: string; name: string } };
    }
  | { status: 'duplicate' }
  | { status: 'limit' };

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

  /**
   * `tx` — транзакция идемпотентности: ключ и членство коммитятся вместе.
   * `invitedBy` фиксирует, кто выдал доступ, — поле есть в схеме и нужно для
   * истории. `select` возвращает пользователя, потому что ответ — Member,
   * а не строка `workspace_members`.
   */
  async addMember(
    tx: Prisma.TransactionClient,
    params: AddMemberParams,
  ): Promise<AddMemberResult> {
    await this.lockWorkspaceForMemberInsertion(tx, params.workspaceId);

    const inserted = await this.insertMemberIfWithinLimit(tx, params);

    if (inserted === 0) {
      return this.resolveFailedMemberInsertion(tx, params);
    }

    return {
      status: 'created',
      member: await this.findCreatedMember(
        tx,
        params.workspaceId,
        params.userId,
      ),
    };
  }

  private async lockWorkspaceForMemberInsertion(
    tx: Prisma.TransactionClient,
    workspaceId: string,
  ): Promise<void> {
    await tx.$queryRaw`
        SELECT id FROM core.workspaces
        WHERE id = ${workspaceId}::uuid
        -- пессимистическая блокировка
        -- блокирует строку от конкурентных изменений другими транзакциями
        -- блокирует от UPDATE, DELETE, SELECT ... FOR UPDATE
        FOR UPDATE
    `;
  }

  private async insertMemberIfWithinLimit(
    tx: Prisma.TransactionClient,
    params: AddMemberParams,
  ): Promise<number> {
    return tx.$executeRaw`
        INSERT INTO core.workspace_members (workspace_id, user_id, role, invited_by)
        SELECT ${params.workspaceId}::uuid,
               ${params.userId}::uuid,
               ${params.role}::"core"."role",
               ${params.actorId}::uuid
        -- проверка лимита участников
        WHERE (
            -- считаем количество участников конкретного workspace
            SELECT count(*) FROM core.workspace_members
            WHERE workspace_id = ${params.workspaceId}::uuid
        ) < ${params.limit}
        -- защита от дубликатов: если пользователь уже состоит в этом workspace, ничего не делаем
        ON CONFLICT (workspace_id, user_id) DO NOTHING`;
  }

  private async resolveFailedMemberInsertion(
    tx: Prisma.TransactionClient,
    params: AddMemberParams,
  ): Promise<{ status: 'duplicate' } | { status: 'limit' }> {
    const memberExists = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: params.workspaceId,
          userId: params.userId,
        },
      },
      select: { userId: true },
    });

    return { status: memberExists ? 'duplicate' : 'limit' };
  }

  private async findCreatedMember(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    userId: string,
  ): Promise<{
    role: Role;
    user: { id: string; name: string };
  }> {
    return tx.workspaceMember.findUniqueOrThrow({
      where: {
        workspaceId_userId: { workspaceId, userId },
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

    // Запись может удалиться после findUnique; P2025 — это отсутствующая запись,
    // а не ошибка обновления, поэтому сервис должен вернуть 404.
    try {
      return await this.prisma.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId, userId } },
        data: { role },
        select: {
          role: true,
          user: { select: { id: true, name: true } },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        return null;
      }

      throw error;
    }
  }

  /**
   * Удаляет членство и все роли этого пользователя на досках воркспейса
   * одной транзакцией. `deleteMany` вместо `delete`: если членство уже удалили
   * параллельным запросом, вернётся 0, а не P2025 — сервис отдаст 404.
   *
   * Без каскада исключённый сохранил бы доступ к доскам воркспейса по явной
   * роли на доске (Р-14), и «исключили» не значило бы «отобрали доступ».
   */
  async deleteMember(workspaceId: string, memberId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.workspaceMember.deleteMany({
        where: { workspaceId, userId: memberId },
      });

      if (removed.count === 0) return false;

      await tx.boardMember.deleteMany({
        where: { userId: memberId, board: { workspaceId } },
      });

      await tx.boardLinkMember.deleteMany({
        where: { userId: memberId, board: { workspaceId } },
      });

      return true;
    });
  }
}
