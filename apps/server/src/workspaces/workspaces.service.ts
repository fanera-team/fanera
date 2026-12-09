import {
  workspaceSchema,
  type WorkspaceMemberList,
  type CreateWorkspaceBody,
  type Workspace,
  type WorkspaceList,
  Role,
  WorkspaceMember,
} from '@fanera/contracts';
import {
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IdempotencyService } from '../common/idempotency/idempotency.service.js';
import { toWorkspace, toWorkspaceMember } from './workspaces.mapper.js';
import { WorkspacesRepository } from './workspaces.repository.js';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly workspaces: WorkspacesRepository,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(userId: string): Promise<WorkspaceList> {
    const rows = await this.workspaces.findActiveByUserId(userId);

    return {
      items: rows.map(({ workspace, role }) => toWorkspace(workspace, role)),
    };
  }

  async getMembers(workspaceId: string): Promise<WorkspaceMemberList> {
    const rows = await this.workspaces.findMembersByWorkspaceId(workspaceId);

    return {
      items: rows.map(({ user, role }) => toWorkspaceMember({ user, role })),
    };
  }

  async create(
    userId: string,
    body: CreateWorkspaceBody,
    idempotencyKey?: string,
  ): Promise<Workspace> {
    return this.idempotency.run(
      {
        userId,
        key: idempotencyKey,
        operation: 'workspace.create',
        request: { method: 'POST', path: '/workspaces', body },
        status: HttpStatus.CREATED,
        responseSchema: workspaceSchema,
      },
      async (tx) => {
        const { workspace, membership } = await this.workspaces.create(tx, {
          name: body.name,
          ownerId: userId,
        });
        return toWorkspace(workspace, membership.role);
      },
    );
  }

  async changeRole(
    workspaceId: string,
    userId: string,
    role: Role,
  ): Promise<WorkspaceMember> {
    const ownerId = await this.workspaces.findOwnerIdByWorkspaceId(workspaceId);

    if (ownerId === null) throw new NotFoundException();
    if (ownerId === userId) throw new ConflictException();

    const row = await this.workspaces.updateRole(workspaceId, userId, role);

    if (!row) throw new NotFoundException();

    return toWorkspaceMember(row);
  }
}
