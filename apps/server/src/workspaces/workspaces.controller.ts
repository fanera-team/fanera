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
  NotImplementedException,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { ApiAccessTokenAuth } from '../common/openapi/api-access-token-auth.decorator.js';
import { ApiErrors } from '../common/openapi/api-errors.decorator.js';
import { IDEMPOTENCY_KEY_HEADER } from '../common/openapi/headers.js';

@ApiAccessTokenAuth()
@Controller('workspaces')
export class WorkspacesController {
  @Get()
  @ApiOperation({
    summary: 'Список workspaces',
    description:
      'Возвращает рабочие пространства текущего пользователя и его роль в каждом из них.',
  })
  @ApiOkResponse({ description: 'ок', standardSchema: workspaceListSchema })
  @ApiErrors(501)
  list(): WorkspaceList {
    throw new NotImplementedException();
  }

  @Post()
  @ApiOperation({
    summary: 'Создать workspace',
    description:
      'Создатель становится владельцем. Повтор с тем же Idempotency-Key вернёт тот же workspace.',
  })
  @ApiHeader(IDEMPOTENCY_KEY_HEADER)
  @ApiCreatedResponse({
    description: 'Создано',
    standardSchema: workspaceSchema,
  })
  @ApiErrors(400, 422, 501)
  create(
    @Body({ schema: createWorkspaceBodySchema }) _body: CreateWorkspaceBody,
  ): Workspace {
    throw new NotImplementedException();
  }
}
