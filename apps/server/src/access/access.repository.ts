import type { Role } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service.js';

/** Роли пользователя на доске из всех источников доступа. */
export type BoardRoleSources = {
  workspaceRole: Role | null;
  boardRole: Role | null;
  linkRoles: Role[];
};

/**
 * Читает источники итоговой роли из core (Р-14, Р-16).
 * Правило «самая сильная роль» живёт в role-hierarchy, а не в SQL.
 */
@Injectable()
export class AccessRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Роль в воркспейсе; null, если пользователь не участник или воркспейс удалён. */
  async findWorkspaceRole(
    userId: string,
    workspaceId: string,
  ): Promise<Role | null> {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true, workspace: { select: { deletedAt: true } } },
    });

    if (membership === null || membership.workspace.deletedAt !== null) {
      return null;
    }

    return membership.role;
  }

  /**
   * Источники роли на доске; null, если доски нет или она/воркспейс удалены.
   * Корзина и restore сюда не ходят: им нужен запрос, который видит удалённые
   * строки, иначе владелец не сможет восстановить доску.
   */
  async findBoardRoleSources(
    userId: string,
    boardId: string,
  ): Promise<BoardRoleSources | null> {
    const board = await this.prisma.board.findUnique({
      where: {
        id: boardId,
        deletedAt: null,
        workspace: { deletedAt: null },
      },
      select: {
        members: { where: { userId }, select: { role: true } },
        workspace: {
          select: { members: { where: { userId }, select: { role: true } } },
        },
        // Роль по ссылке действует, пока ссылку не отозвали (Р-42).
        // boardId в link — сверка денормализации: роль чужой доски не должна протечь.
        linkMembers: {
          where: { userId, link: { boardId, revokedAt: null } },
          select: { link: { select: { role: true } } },
        },
      },
    });

    if (board === null) return null;

    return {
      workspaceRole: firstRole(board.workspace.members),
      boardRole: firstRole(board.members),
      linkRoles: board.linkMembers.map(({ link }) => link.role),
    };
  }
}

/** Отфильтрованная связь возвращает 0 или 1 строку; роль есть только у найденной. */
function firstRole(members: readonly { role: Role }[]): Role | null {
  return members[0]?.role ?? null;
}
