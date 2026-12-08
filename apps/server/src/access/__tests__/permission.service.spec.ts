import type { Role } from '@fanera/contracts';
import { Test } from '@nestjs/testing';
import {
  AccessRepository,
  type BoardRoleSources,
} from '../access.repository.js';
import { PermissionService } from '../permission.service.js';

describe('PermissionService', () => {
  const access = {
    findBoardRoleSources: vi.fn<() => Promise<BoardRoleSources | null>>(),
    findWorkspaceRole: vi.fn<() => Promise<Role | null>>(),
  };
  let permissions: PermissionService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PermissionService,
        { provide: AccessRepository, useValue: access },
      ],
    }).compile();
    permissions = moduleRef.get(PermissionService);
  });

  it.each<{
    name: string;
    sources: BoardRoleSources;
    expected: Role;
  }>([
    {
      name: 'воркспейс даёт самую сильную роль',
      sources: {
        workspaceRole: 'owner',
        boardRole: 'editor',
        linkRoles: ['viewer', 'editor'],
      },
      expected: 'owner',
    },
    {
      name: 'доска даёт самую сильную роль',
      sources: {
        workspaceRole: 'editor',
        boardRole: 'owner',
        linkRoles: ['viewer', 'editor'],
      },
      expected: 'owner',
    },
    {
      name: 'одна из нескольких ссылок даёт самую сильную роль',
      sources: {
        workspaceRole: 'viewer',
        boardRole: 'viewer',
        linkRoles: ['viewer', 'editor'],
      },
      expected: 'editor',
    },
  ])('$name', async ({ sources, expected }) => {
    access.findBoardRoleSources.mockResolvedValue(sources);

    await expect(permissions.getRole('user', 'board')).resolves.toBe(expected);
    expect(access.findBoardRoleSources).toHaveBeenCalledWith('user', 'board');
  });

  it('возвращает null, если нет доски или ни одного источника', async () => {
    access.findBoardRoleSources.mockResolvedValueOnce(null);
    await expect(permissions.getRole('user', 'board')).resolves.toBeNull();

    access.findBoardRoleSources.mockResolvedValueOnce({
      workspaceRole: null,
      boardRole: null,
      linkRoles: [],
    });
    await expect(permissions.getRole('user', 'board')).resolves.toBeNull();
  });

  it('делегирует проверку роли воркспейса репозиторию', async () => {
    access.findWorkspaceRole.mockResolvedValue('viewer');

    await expect(
      permissions.getWorkspaceRole('user', 'workspace'),
    ).resolves.toBe('viewer');
    expect(access.findWorkspaceRole).toHaveBeenCalledWith('user', 'workspace');
  });
});
