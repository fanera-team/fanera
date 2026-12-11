import {
  boardListSchema,
  boardSchema,
  createBoardBodySchema,
  listBoardsQuerySchema,
  updateBoardBodySchema,
  uuidSchema,
  type Board,
  type BoardList,
  type CreateBoardBody,
  type ListBoardsQuery,
  type UpdateBoardBody,
} from '@fanera/contracts';
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { RequireRole } from '../access/require-role.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { parseIdempotencyKey } from '../common/idempotency/idempotency-key.js';
import { ApiAccessTokenAuth } from '../common/openapi/api-access-token-auth.decorator.js';
import { ApiErrors } from '../common/openapi/api-errors.decorator.js';
import { IDEMPOTENCY_KEY_HEADER } from '../common/openapi/headers.js';
import { BoardsService } from './boards.service.js';

@ApiAccessTokenAuth()
@Controller()
export class BoardsController {
  constructor(private readonly boards: BoardsService) {}

  @Get('workspaces/:workspaceId/boards')
  @RequireRole({ workspace: 'viewer' })
  @ApiOperation({ summary: 'Список досок рабочего пространства' })
  @ApiOkResponse({ description: 'ок', standardSchema: boardListSchema })
  @ApiErrors(404, 422)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', { schema: uuidSchema }) workspaceId: string,
    @Query({ schema: listBoardsQuerySchema }) query: ListBoardsQuery,
  ): Promise<BoardList> {
    return this.boards.list(user.id, workspaceId, query);
  }

  @Post('workspaces/:workspaceId/boards')
  @RequireRole({ workspace: 'editor' })
  @ApiOperation({ summary: 'Создать доску' })
  @ApiHeader(IDEMPOTENCY_KEY_HEADER)
  @ApiCreatedResponse({ description: 'Создано', standardSchema: boardSchema })
  @ApiErrors(400, 403, 404, 422)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', { schema: uuidSchema }) workspaceId: string,
    @Body({ schema: createBoardBodySchema }) body: CreateBoardBody,
    @Headers('idempotency-key') header: unknown,
  ): Promise<Board> {
    const idempotencyKey = parseIdempotencyKey(header);

    return this.boards.create(user.id, workspaceId, body, idempotencyKey);
  }

  @Get('boards/:boardId')
  @RequireRole({ board: 'viewer' })
  @ApiOperation({
    summary: 'Получить доску по id',
    description:
      'Только основная информация. Содержимое приходит по WebSocket.',
  })
  @ApiOkResponse({ description: 'OK', standardSchema: boardSchema })
  @ApiErrors(404, 422)
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boardId', { schema: uuidSchema }) boardId: string,
  ): Promise<Board> {
    return this.boards.get(user.id, boardId);
  }

  @Patch('boards/:boardId')
  @RequireRole({ board: 'editor' })
  @ApiOperation({ summary: 'Переименовать доску' })
  @ApiOkResponse({ description: 'OK', standardSchema: boardSchema })
  @ApiErrors(400, 403, 404, 422)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boardId', { schema: uuidSchema }) boardId: string,
    @Body({ schema: updateBoardBodySchema }) body: UpdateBoardBody,
  ): Promise<Board> {
    return this.boards.update(user.id, boardId, body);
  }
}
