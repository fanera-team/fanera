import type { Role } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import { AccessRepository } from './access.repository.js';
import { strongestRole } from './role-hierarchy.js';

/**
 * Единая проверка прав для HTTP и WebSocket (Р-16).
 * Возвращает роль, а не бросает HTTP-исключения: WS-шлюз маппит
 * «нет доступа» и «не хватает роли» в свои коды ошибок.
 */
@Injectable()
export class PermissionService {
  constructor(private readonly access: AccessRepository) {}

  /**
   * Итоговая роль на доске: max(воркспейс, доска, активные ссылки).
   * Удалённые доска или воркспейс доступа не дают; корзина и restore
   * проверяют права отдельно, по строке, которую этот метод не видит.
   */
  async getRole(userId: string, boardId: string): Promise<Role | null> {
    const sources = await this.access.findBoardRoleSources(userId, boardId);
    if (sources === null) return null;

    return strongestRole(
      sources.workspaceRole,
      sources.boardRole,
      ...sources.linkRoles,
    );
  }

  /** Роль в воркспейсе; null, если пользователь не участник. */
  async getWorkspaceRole(
    userId: string,
    workspaceId: string,
  ): Promise<Role | null> {
    return this.access.findWorkspaceRole(userId, workspaceId);
  }
}
