import type { Role } from '@fanera/contracts';

/** Сила роли: больше — больше прав. */
const ROLE_RANK: Record<Role, number> = {
  viewer: 1,
  editor: 2,
  owner: 3,
};

/** Ранг источника роли: отсутствие доступа слабее любой роли. */
function roleRank(role: Role | null): number {
  return role === null ? 0 : ROLE_RANK[role];
}

/**
 * Самая сильная роль из всех источников (Р-14).
 * Один источник может быть null — например, роли в воркспейсе нет,
 * а роль на доске есть. Если доступа нет нигде — null.
 */
export function strongestRole(
  ...roleSources: readonly (Role | null)[]
): Role | null {
  let strongest: Role | null = null;

  for (const role of roleSources) {
    if (roleRank(role) > roleRank(strongest)) {
      strongest = role;
    }
  }

  return strongest;
}

/** Хватает ли итоговой роли для действия, которое требует required. */
export function hasRoleAtLeast(actual: Role | null, required: Role): boolean {
  return roleRank(actual) >= roleRank(required);
}
