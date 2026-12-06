import type { Me } from '@fanera/contracts';
import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { toMe } from './users.mapper.js';
import { UsersRepository } from './users.repository.js';

type CreateUser = { email: string; name: string; passwordHash: string };

function isDuplicateEmail(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.length === 1 && target[0] === 'email';
  }

  // Prisma 7 с @prisma/adapter-pg кладёт имя ограничения в ошибку адаптера.
  const adapterError = error.meta?.driverAdapterError;
  if (
    typeof adapterError !== 'object' ||
    adapterError === null ||
    !('cause' in adapterError)
  ) {
    return false;
  }
  const cause = adapterError.cause;
  if (typeof cause !== 'object' || cause === null || !('constraint' in cause)) {
    return false;
  }
  const constraint = cause.constraint;
  return (
    error.meta?.modelName === 'User' &&
    typeof constraint === 'object' &&
    constraint !== null &&
    'index' in constraint &&
    constraint.index === 'users_email_key'
  );
}

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async create(data: CreateUser, tx?: Prisma.TransactionClient): Promise<Me> {
    try {
      return toMe(await this.users.create(tx, data));
    } catch (error) {
      if (isDuplicateEmail(error)) throw new ConflictException();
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
