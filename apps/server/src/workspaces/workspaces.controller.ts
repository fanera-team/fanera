import {
  createWorkspaceBodySchema,
  workspaceListSchema,
  workspaceSchema,
  type CreateWorkspaceBody,
  type Workspace,
  type WorkspaceList,
} from '@fanera/contracts';
import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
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
