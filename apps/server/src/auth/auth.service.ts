import type {
  AuthResponse,
  LoginBody,
  Me,
  RegisterBody,
} from '@fanera/contracts';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';
import { AccessTokenService } from './access-token.service.js';
import { PasswordService } from './password.service.js';
import { RefreshSessionService } from './refresh-session.service.js';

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
  ) {}

  async register(input: RegisterBody): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(input.password);
    let user: Me;
    try {
      user = await this.users.create({
        email: input.email,
        name: input.name,
        passwordHash,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException();
      }
      throw error;
    }
    return this.startSession(user);
  }

  async login(input: LoginBody): Promise<AuthResult> {
    const userId = await this.verifyPasswordForEmail(
      input.email,
      input.password,
    );
    if (userId === null) throw new UnauthorizedException();
    const user = await this.users.findById(userId);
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

  hashPassword(password: string): Promise<string> {
    return this.passwords.hash(password);
  }

  async verifyPasswordForEmail(
    email: string,
    password: string,
  ): Promise<string | null> {
    const user = await this.users.findForAuthenticationByEmail(email);
    if (user === null || user.passwordHash === null) {
      await this.passwords.verify(password, DUMMY_PASSWORD_HASH);
      return null;
    }

    const matches = await this.passwords.verify(password, user.passwordHash);
    return matches ? user.id : null;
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
      user: { id: user.id, name: user.name, avatarUrl: user.avatarUrl },
    };
  }
}
