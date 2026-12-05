import type { Me } from '@fanera/contracts';
import { Injectable } from '@nestjs/common';
import { UsersRepository } from './users.repository.js';

type CreateUser = { email: string; name: string; passwordHash: string };

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async create(data: CreateUser): Promise<Me> {
    return this.toMe(await this.users.create(data));
  }

  async findById(id: string): Promise<Me | null> {
    const user = await this.users.findById(id);
    return user === null ? null : this.toMe(user);
  }

  async findByEmail(email: string): Promise<Me | null> {
    const user = await this.users.findByEmail(email);
    return user === null ? null : this.toMe(user);
  }

  /** Только для входа: вызывающий код не должен возвращать хэш клиенту. */
  findForAuthenticationByEmail(email: string) {
    return this.users.findForAuthenticationByEmail(email);
  }

  private toMe(user: { id: string; email: string; name: string }): Me {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: null,
    };
  }
}
