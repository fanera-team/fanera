import type { Me } from '@fanera/contracts';
import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { isUniqueViolation } from '../infra/prisma/is-unique-violation.js';
import { toMe } from './users.mapper.js';
import { UsersRepository } from './users.repository.js';

type CreateUser = { email: string; name: string; passwordHash: string };

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async create(data: CreateUser, tx?: Prisma.TransactionClient): Promise<Me> {
    try {
      return toMe(await this.users.create(tx, data));
    } catch (error) {
      if (
        isUniqueViolation(error, {
          modelName: 'User',
          fields: ['email'],
          index: 'users_email_key',
        })
      ) {
        throw new ConflictException();
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Me | null> {
    const user = await this.users.findById(id);
    return user === null ? null : toMe(user);
  }

  async findByEmail(email: string): Promise<Me | null> {
    const user = await this.users.findByEmail(email);
    return user === null ? null : toMe(user);
  }

  /** Только для входа: публичный профиль отделён от хэша пароля. */
  async findForAuthenticationByEmail(email: string) {
    const record = await this.users.findForAuthenticationByEmail(email);
    return record === null
      ? null
      : { user: toMe(record), passwordHash: record.passwordHash };
  }
}
