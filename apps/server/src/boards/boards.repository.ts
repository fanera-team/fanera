import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';
import type { BoardCursor } from './boards.cursor.js';

const ownerSelect = { select: { id: true, name: true } } as const;

type BoardPageParams = {
  userId: string;
  limit: number;
  cursor?: BoardCursor;
};

/**
 * Роль пользователя из всех источников нужна каталогу для myRole,
 * поэтому страница сразу тянет его членство и активные link-роли.
 */
function boardPageInclude(userId: string) {
  return {
    owner: ownerSelect,
    members: { where: { userId }, select: { role: true } },
    linkMembers: {
      where: { userId, link: { revokedAt: null } },
      select: { link: { select: { role: true, boardId: true } } },
    },
  } satisfies Prisma.BoardInclude;
}

@Injectable()
export class BoardsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Страница каталога: keyset по `updatedAt desc, id desc`, limit + 1 строка. */
  findPageByWorkspace(workspaceId: string, params: BoardPageParams) {
    const { userId, limit, cursor } = params;

    return this.prisma.board.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        ...(cursor === undefined
          ? {}
          : {
              OR: [
                { updatedAt: { lt: cursor.updatedAt } },
                { updatedAt: cursor.updatedAt, id: { lt: cursor.id } },
              ],
            }),
      },
      include: boardPageInclude(userId),
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
  }

  /** Доска и членство owner — одна транзакция. */
  async create(
    tx: Prisma.TransactionClient,
    params: { workspaceId: string; title: string; ownerId: string },
  ) {
    const board = await tx.board.create({
      data: {
        workspaceId: params.workspaceId,
        title: params.title,
        ownerId: params.ownerId,
      },
      include: { owner: ownerSelect },
    });

    const membership = await tx.boardMember.create({
      data: {
        boardId: board.id,
        userId: params.ownerId,
        role: 'owner',
      },
    });

    return { board, membership };
  }

  /** Активная доска (не в корзине, воркспейс не удалён) с владельцем. */
  findById(boardId: string) {
    return this.prisma.board.findFirst({
      where: { id: boardId, deletedAt: null, workspace: { deletedAt: null } },
      include: { owner: ownerSelect },
    });
  }

  /** Число обновлённых строк; 0 — активной доски нет. Решение об ошибке — на сервисе. */
  async updateTitle(boardId: string, title: string): Promise<number> {
    const { count } = await this.prisma.board.updateMany({
      where: { id: boardId, deletedAt: null },
      data: { title },
    });

    return count;
  }
}
