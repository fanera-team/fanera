import {
  boardSchema,
  type Board,
  type BoardList,
  type CreateBoardBody,
  type ListBoardsQuery,
  type Role,
  type UpdateBoardBody,
} from '@fanera/contracts';
import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { PermissionService } from '../access/permission.service.js';
import { strongestRole } from '../access/role-hierarchy.js';
import { IdempotencyService } from '../common/idempotency/idempotency.service.js';
import { decodeCursor, encodeCursor } from './boards.cursor.js';
import { toBoard, toBoardSummary } from './boards.mapper.js';
import { BoardsRepository } from './boards.repository.js';

type BoardRoleRow = {
  id: string;
  members: { role: Role }[];
  linkMembers: { link: { role: Role; boardId: string } }[];
};

@Injectable()
export class BoardsService {
  constructor(
    private readonly boards: BoardsRepository,
    private readonly permissions: PermissionService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(
    userId: string,
    workspaceId: string,
    query: ListBoardsQuery,
  ): Promise<BoardList> {
    const cursor =
      query.cursor === undefined ? undefined : decodeCursor(query.cursor);

    // Роль нужна для myRole в ответе; null — вызов мимо HTTP-guard или доступ уже отозван.
    const workspaceRole = await this.permissions.getWorkspaceRole(
      userId,
      workspaceId,
    );
    if (workspaceRole === null) throw new NotFoundException();

    const rows = await this.boards.findPageByWorkspace(workspaceId, {
      userId,
      limit: query.limit,
      cursor,
    });

    // Лишняя строка показывает, есть ли следующая страница.
    const hasMore = rows.length > query.limit;
    const page = hasMore ? rows.slice(0, query.limit) : rows;
    const last = page[page.length - 1];

    const nextCursor =
      hasMore && last !== undefined
        ? encodeCursor({ updatedAt: last.updatedAt, id: last.id })
        : null;

    return {
      items: page.map((row) =>
        toBoardSummary(row, this.roleOnBoard(workspaceRole, row)),
      ),
      nextCursor,
    };
  }

  async create(
    userId: string,
    workspaceId: string,
    body: CreateBoardBody,
    idempotencyKey?: string,
  ): Promise<Board> {
    return this.idempotency.run(
      {
        userId,
        key: idempotencyKey,
        operation: 'board.create',
        request: {
          method: 'POST',
          path: `/workspaces/${workspaceId}/boards`,
          body,
        },
        status: HttpStatus.CREATED,
        responseSchema: boardSchema,
      },
      async (tx) => {
        const { board, membership } = await this.boards.create(tx, {
          workspaceId,
          title: body.title,
          ownerId: userId,
        });

        return toBoard(board, membership.role);
      },
    );
  }

  async update(
    userId: string,
    boardId: string,
    body: UpdateBoardBody,
  ): Promise<Board> {
    const updatedCount = await this.boards.updateTitle(boardId, body.title);
    if (updatedCount === 0) throw new NotFoundException();

    return this.get(userId, boardId);
  }

  async get(userId: string, boardId: string): Promise<Board> {
    const board = await this.boards.findById(boardId);
    if (board === null) throw new NotFoundException();

    const myRole = await this.permissions.getRole(userId, boardId);
    if (myRole === null) throw new NotFoundException();

    return toBoard(board, myRole);
  }

  private roleOnBoard(workspaceRole: Role, row: BoardRoleRow): Role {
    const boardRole = row.members[0]?.role ?? null;

    // linkMembers тянет ссылки пользователя на все доски,
    // boardId — сверка денормализации: роль чужой доски не должна протечь в myRole.
    const linkRoles = row.linkMembers
      .filter(({ link }) => link.boardId === row.id)
      .map(({ link }) => link.role);

    return (
      strongestRole(workspaceRole, boardRole, ...linkRoles) ?? workspaceRole
    );
  }
}
