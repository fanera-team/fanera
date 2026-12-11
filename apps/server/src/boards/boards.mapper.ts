import type { Board, BoardSummary, Role } from '@fanera/contracts';

type BoardRow = {
  id: string;
  workspaceId: string;
  title: string;
  updatedAt: Date;
  owner: { id: string; name: string };
};

export function toBoardSummary(row: BoardRow, myRole: Role): BoardSummary {
  return {
    id: row.id,
    title: row.title,
    owner: {
      id: row.owner.id,
      name: row.owner.name,
      // Колонки аватара пока нет — как в users.mapper.ts.
      avatarUrl: null,
    },
    myRole,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toBoard(row: BoardRow, myRole: Role): Board {
  return {
    ...toBoardSummary(row, myRole),
    workspaceId: row.workspaceId,
  };
}
