import type { Role, Workspace } from '@fanera/contracts';

type WorkspaceRow = {
  id: string;
  name: string;
  createdAt: Date;
};

export function toWorkspace(row: WorkspaceRow, role: Role): Workspace {
  return {
    id: row.id,
    name: row.name,
    myRole: role,
    createdAt: row.createdAt.toISOString(),
  };
}
