import {
  workspaceSchema,
  workspaceMemberSchema,
  type WorkspaceMemberList,
  type CreateWorkspaceBody,
  type Workspace,
  type WorkspaceList,
  type Role,
  type WorkspaceMember,
} from '@fanera/contracts';
import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IdempotencyService } from '../common/idempotency/idempotency.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { isUniqueViolation } from '../infra/prisma/is-unique-violation.js';
import { toWorkspace, toWorkspaceMember } from './workspaces.mapper.js';
import { WorkspacesRepository } from './workspaces.repository.js';
import { PermissionService } from '../access/permission.service.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly workspaces: WorkspacesRepository,
    private readonly idempotency: IdempotencyService,
    private readonly permissions: PermissionService,
    private readonly users: UsersService,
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

  async addMember(
    actorId: string,
    workspaceId: string,
    memberId: string,
    role: Role,
    idempotencyKey?: string,
  ): Promise<WorkspaceMember> {
    try {
      return await this.idempotency.run(
        {
          userId: actorId,
          key: idempotencyKey,
          operation: 'workspace.addMember',
          request: {
            method: 'POST',
            path: `/workspaces/${workspaceId}/members`,
            body: { userId: memberId, role },
          },
          status: HttpStatus.CREATED,
          responseSchema: workspaceMemberSchema,
        },
        async (tx) => {
          const actorRole = await this.permissions.getWorkspaceRole(
            actorId,
            workspaceId,
          );

          if (actorRole !== 'owner' && role === 'owner') {
            throw new BadRequestException();
          }

          const userExists = await this.users.findById(memberId);

          if (!userExists) throw new NotFoundException();

          const memberExists = await this.workspaces.findMember(
            workspaceId,
            memberId,
          );

          if (memberExists) throw new ConflictException();

          const member = await this.workspaces.addMember(tx, {
            workspaceId,
            actorId,
            userId: memberId,
            role,
          });

          return toWorkspaceMember(member);
        },
      );
    } catch (error) {
      if (
        isUniqueViolation(error, {
          modelName: Prisma.ModelName.WorkspaceMember,
          constraintIndex: 'workspace_members_pkey',
        })
      ) {
        throw new ConflictException();
      }

      throw error;
    }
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
