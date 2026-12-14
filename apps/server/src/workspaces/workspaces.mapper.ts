import type {
  Role,
  UserPublic,
  Workspace,
  WorkspaceMember,
} from '@fanera/contracts';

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

type WorkspaceMemberRow = {
  // user: UserPublic;
  user: Pick<UserPublic, 'id' | 'name'>;
  role: Role;
};

export function toWorkspaceMember(row: WorkspaceMemberRow): WorkspaceMember {
  return {
    // avatarUrl захардкожено, пока не пофиксим расхождение зод схемы и модели User
    user: { ...row.user, avatarUrl: null },
    role: row.role,
    source: 'workspace',
  };
}
