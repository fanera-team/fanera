import type {
  AuthResponse,
  LoginBody,
  Me,
  RegisterBody,
} from '@fanera/contracts';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service.js';
import { toAuthUser } from '../users/users.mapper.js';
import { UsersService } from '../users/users.service.js';
import { AccessTokenService } from './tokens/access-token.service.js';
import { PasswordService } from './password/password.service.js';
import { RefreshSessionService } from './sessions/refresh-session.service.js';

type AuthResult = { body: AuthResponse; refreshToken: string };

// Argon2id с теми же параметрами, что PasswordService.hash.
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$54VyJ7wHRiB3kT1dJU/L4w$YBnoiLzR2xSM6vxHty9M00nU5zlfyN6x8q4fqlZdpFQ';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshSessions: RefreshSessionService,
    private readonly prisma: PrismaService,
  ) {}

  async register(input: RegisterBody): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(input.password);
    const { user, refreshToken } = await this.prisma.$transaction(
      async (tx) => {
        const user = await this.users.create(
          {
            email: input.email,
            name: input.name,
            passwordHash,
          },
          tx,
        );
        const refreshToken = await this.refreshSessions.issue(user.id, tx);
        return { user, refreshToken };
      },
    );
    return { body: await this.accessResponse(user), refreshToken };
  }

  async login(input: LoginBody): Promise<AuthResult> {
    const user = await this.authenticate(input.email, input.password);
    if (user === null) throw new UnauthorizedException();
    return this.startSession(user);
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const userId = await this.refreshSessions.findUserId(refreshToken);
    if (userId === null) throw new UnauthorizedException();
    const user = await this.users.findById(userId);
    if (user === null) throw new UnauthorizedException();
    return this.accessResponse(user);
  }

  logout(refreshToken: string): Promise<void> {
    return this.refreshSessions.revoke(refreshToken);
  }

  private async authenticate(
    email: string,
    password: string,
  ): Promise<Me | null> {
    const user = await this.users.findForAuthenticationByEmail(email);
    if (user === null || user.passwordHash === null) {
      await this.passwords.verify(password, DUMMY_PASSWORD_HASH);
      return null;
    }

    const matches = await this.passwords.verify(password, user.passwordHash);
    return matches ? user.user : null;
  }

  private async startSession(user: Me): Promise<AuthResult> {
    const refreshToken = await this.refreshSessions.issue(user.id);
    return {
      body: await this.accessResponse(user),
      refreshToken,
    };
  }

  private async accessResponse(user: Me): Promise<AuthResponse> {
    return {
      accessToken: await this.accessTokens.issue(user.id),
      expiresIn: this.accessTokens.expiresIn,
      user: toAuthUser(user),
    };
  }
}
