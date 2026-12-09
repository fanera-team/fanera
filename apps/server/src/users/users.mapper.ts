import type { AuthResponse, Me } from '@fanera/contracts';

export function toMe(user: { id: string; email: string; name: string }): Me {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: null,
  };
}

export function toAuthUser(user: Me): AuthResponse['user'] {
  return { id: user.id, name: user.name, avatarUrl: user.avatarUrl };
}
