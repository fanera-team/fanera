import type { Role } from '@fanera/contracts';
import { hasRoleAtLeast, strongestRole } from '../role-hierarchy.js';

const LEVELS = [null, 'viewer', 'editor', 'owner'] as const;

type Level = (typeof LEVELS)[number];

function levelName(role: Level): string {
  return role ?? 'нет';
}

function levelRank(role: Role | null): number {
  return LEVELS.indexOf(role);
}

/** Ожидание по порядку силы: owner > editor > viewer > нет доступа. */
function expectedStrongest(roles: readonly (Role | null)[]): Role | null {
  return roles.reduce<Role | null>((strongest, role) => {
    return levelRank(role) > levelRank(strongest) ? role : strongest;
  }, null);
}

const combinations = LEVELS.flatMap((workspace) =>
  LEVELS.flatMap((board) =>
    LEVELS.map((link) => ({
      name: `воркспейс=${levelName(workspace)}, доска=${levelName(board)}, ссылка=${levelName(link)}`,
      sources: [workspace, board, link] as (Role | null)[],
      expected: expectedStrongest([workspace, board, link]),
    })),
  ),
);

describe('strongestRole', () => {
  it.each(combinations)('$name → $expected', ({ sources, expected }) => {
    expect(strongestRole(...sources)).toBe(expected);
  });

  it('учитывает несколько ссылок и игнорирует null', () => {
    expect(strongestRole(null, null, 'viewer', 'editor', null)).toBe('editor');
    expect(strongestRole('viewer', 'owner', 'editor')).toBe('owner');
    expect(strongestRole()).toBeNull();
  });
});

describe('hasRoleAtLeast', () => {
  const actualRoles = LEVELS;
  const requiredRoles = LEVELS.filter((role): role is Role => role !== null);

  const cases = actualRoles.flatMap((actual) =>
    requiredRoles.map((required) => ({
      name: `${levelName(actual)} и требуется ${required}`,
      actual,
      required,
      expected: levelRank(actual) >= levelRank(required),
    })),
  );

  it.each(cases)('$name → $expected', ({ actual, required, expected }) => {
    expect(hasRoleAtLeast(actual, required)).toBe(expected);
  });
});
