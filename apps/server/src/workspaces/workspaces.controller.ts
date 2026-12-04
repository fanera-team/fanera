import {
  createWorkspaceBodySchema,
  workspaceListSchema,
  workspaceSchema,
  type CreateWorkspaceBody,
  type Workspace,
  type WorkspaceList,
} from '@fanera/contracts';
import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import {
  RequestUserGuard,
  type AuthenticatedRequest,
} from '../auth/request-user.guard.js';
import { parseIdempotencyKey } from '../common/idempotency/idempotency-key.js';
import { ApiAccessTokenAuth } from '../common/openapi/api-access-token-auth.decorator.js';
import { ApiErrors } from '../common/openapi/api-errors.decorator.js';
import { IDEMPOTENCY_KEY_HEADER } from '../common/openapi/headers.js';
import { WorkspacesService } from './workspaces.service.js';

@ApiAccessTokenAuth()
@UseGuards(RequestUserGuard)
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
  list(@Req() request: AuthenticatedRequest): Promise<WorkspaceList> {
    return this.workspaces.list(request.user.id);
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
    @Req() request: AuthenticatedRequest,
    @Body({ schema: createWorkspaceBodySchema }) body: CreateWorkspaceBody,
    @Headers('idempotency-key') header: unknown,
  ): Promise<Workspace> {
    const idempotencyKey = parseIdempotencyKey(header);

    return this.workspaces.create(request.user.id, body, idempotencyKey);
  }
}
