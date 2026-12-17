import {
  createWorkspaceBodySchema,
  uuidSchema,
  workspaceListSchema,
  workspaceMemberListSchema,
  workspaceMemberSchema,
  workspaceSchema,
  updateMemberRoleSchema,
  addWorkspaceMemberBodySchema,
  type CreateWorkspaceBody,
  type Workspace,
  type WorkspaceList,
  type WorkspaceMemberList,
  type WorkspaceMember,
  type UpdateMemberRole,
  type AddWorkspaceMemberBody,
} from '@fanera/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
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
import { parseUuidField } from '../common/parse-uuid.js';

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

  /**
   * Добавление участника по `userId`, а не по email: пока почта не
   * подтверждается (Р-55), адрес не доказывает владельца аккаунта, и доступ
   * получил бы тот, кто зарегистрировался на чужой адрес. Приглашения по
   * email — отдельная задача T4-05.
   *
   * В docs/system-design/api/rest_api.yml этой ручки пока нет: по Р-47 её
   * контракт нужно согласовать отдельным PR с фронтом до мержа реализации.
   */
  @Post(':workspaceId/members')
  @RequireRole({ workspace: 'editor' })
  @ApiHeader(IDEMPOTENCY_KEY_HEADER)
  @ApiCreatedResponse({
    description: 'Участник добавлен',
    standardSchema: workspaceMemberSchema,
  })
  @ApiErrors(400, 403, 404, 409, 422)
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', { schema: uuidSchema }) workspaceId: string,
    @Body({ schema: addWorkspaceMemberBodySchema })
    body: AddWorkspaceMemberBody,
    @Headers('idempotency-key') header: unknown,
  ): Promise<WorkspaceMember> {
    const idempotencyKey = parseIdempotencyKey(header);

    return this.workspaces.addMember(
      user.id,
      workspaceId,
      body.userId,
      body.role,
      idempotencyKey,
    );
  }

  @Patch(':workspaceId/members/:userId')
  @RequireRole({ workspace: 'owner' })
  @ApiOperation({
    summary: 'Изменить роль участника (owner)',
  })
  @ApiOkResponse({
    description:
      'событие `board:permission-changed` пока не отправляется: realtime-слой ещё не реализован',
    standardSchema: workspaceMemberSchema,
  })
  @ApiErrors(403, 404, 409, 422)
  @ApiParam({
    name: 'userId',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  updateRole(
    @Param('workspaceId', { schema: uuidSchema }) workspaceId: string,
    @Param('userId') userId: string,
    @Body({ schema: updateMemberRoleSchema }) body: UpdateMemberRole,
  ): Promise<WorkspaceMember> {
    return this.workspaces.changeRole(
      workspaceId,
      parseUuidField(userId, 'userId'),
      body.role,
    );
  }

  @Delete(':workspaceId/members/:userId')
  @RequireRole({ workspace: 'viewer' })
  @ApiOperation({
    summary: 'Исключить участника (owner) или выйти самому',
    description:
      'событие `board:kicked` пока не отправляется: realtime-слой ещё не реализован',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiErrors(403, 404, 409, 422)
  @ApiParam({
    name: 'userId',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  deleteMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', { schema: uuidSchema }) workspaceId: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    return this.workspaces.deleteMember(
      user.id,
      workspaceId,
      parseUuidField(userId, 'userId'),
    );
  }
}
