import {
  createWorkspaceBodySchema,
  uuidSchema,
  workspaceListSchema,
  workspaceMemberListSchema,
  workspaceSchema,
  type CreateWorkspaceBody,
  type Workspace,
  type WorkspaceList,
  type WorkspaceMemberList,
} from '@fanera/contracts';
import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { parseIdempotencyKey } from '../common/idempotency/idempotency-key.js';
import { ApiAccessTokenAuth } from '../common/openapi/api-access-token-auth.decorator.js';
import { ApiErrors } from '../common/openapi/api-errors.decorator.js';
import { IDEMPOTENCY_KEY_HEADER } from '../common/openapi/headers.js';
import { WorkspacesService } from './workspaces.service.js';
import { RequireRole } from '../access/require-role.decorator.js';

@ApiAccessTokenAuth()
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  @ApiOperation({
    summary: 'Список workspaces',
    description:
      'Возвращает активные workspaces, в которых состоит текущий пользователь, и его роль в каждом из них.',
  })
  @ApiOkResponse({ description: 'ок', standardSchema: workspaceListSchema })
  list(@CurrentUser() user: AuthenticatedUser): Promise<WorkspaceList> {
    return this.workspaces.list(user.id);
  }

  @Get(':workspaceId/members')
  @RequireRole({ workspace: 'viewer' })
  @ApiOperation({
    summary: 'Участники воркспейса',
  })
  @ApiOkResponse({
    description: 'ok',
    standardSchema: workspaceMemberListSchema,
  })
  @ApiErrors(404, 422)
  getMembers(
    @Param('workspaceId', { schema: uuidSchema }) workspaceId: string,
  ): Promise<WorkspaceMemberList> {
    return this.workspaces.getMembers(workspaceId);
  }

  @Post()
  @ApiOperation({
    summary: 'Создать workspace',
    description:
      'Создатель становится владельцем. Повтор с тем же Idempotency-Key вернёт тот же workspace.',
  })
  @ApiHeader(IDEMPOTENCY_KEY_HEADER)
  @ApiCreatedResponse({
    description: 'Workspace создан. У создателя myRole: owner.',
    standardSchema: workspaceSchema,
  })
  @ApiErrors(400, 422)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createWorkspaceBodySchema }) body: CreateWorkspaceBody,
    @Headers('idempotency-key') header: unknown,
  ): Promise<Workspace> {
    const idempotencyKey = parseIdempotencyKey(header);

    return this.workspaces.create(user.id, body, idempotencyKey);
  }
}
