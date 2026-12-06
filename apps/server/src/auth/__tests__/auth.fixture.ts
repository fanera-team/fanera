import { Test } from '@nestjs/testing';
import type { Mock } from 'vitest';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { UsersService } from '../../users/users.service.js';
import { AuthService } from '../auth.service.js';
import { PasswordService } from '../password/password.service.js';
import { RefreshSessionService } from '../sessions/refresh-session.service.js';
import { AccessTokenService } from '../tokens/access-token.service.js';

export const authUser = {
  id: '019ac6a0-75bd-7653-beda-6fb26985a970',
  email: 'alice@fanera.local',
  name: 'Alice',
  avatarUrl: null,
};

type AuthFixture = {
  auth: AuthService;
  users: { create: Mock; findForAuthenticationByEmail: Mock; findById: Mock };
  passwords: { hash: Mock; verify: Mock };
  accessTokens: { issue: Mock; expiresIn: number };
  refreshSessions: { issue: Mock; findUserId: Mock; revoke: Mock };
  prisma: { $transaction: Mock };
};

export async function createAuthFixture(): Promise<AuthFixture> {
  const users = {
    create: vi.fn(),
    findForAuthenticationByEmail: vi.fn(),
    findById: vi.fn(),
  };
  const passwords = { hash: vi.fn(), verify: vi.fn() };
  const accessTokens = {
    issue: vi.fn().mockResolvedValue('signed-access-token'),
    expiresIn: 900,
  };
  const refreshSessions = {
    issue: vi.fn().mockResolvedValue('random-refresh-token'),
    findUserId: vi.fn(),
    revoke: vi.fn(),
  };
  const prisma = {
    $transaction: vi.fn(async (run: (tx: object) => Promise<unknown>) =>
      run({}),
    ),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      AuthService,
      { provide: UsersService, useValue: users },
      { provide: PasswordService, useValue: passwords },
      { provide: AccessTokenService, useValue: accessTokens },
      { provide: RefreshSessionService, useValue: refreshSessions },
      { provide: PrismaService, useValue: prisma },
    ],
  }).compile();
  return {
    auth: moduleRef.get(AuthService),
    users,
    passwords,
    accessTokens,
    refreshSessions,
    prisma,
  };
}
