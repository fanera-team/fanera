import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';

// Только публичные поля: passwordHash не должен уйти дальше репозитория.
const publicSelect = { id: true, email: true, name: true } as const;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tx: Prisma.TransactionClient | undefined,
    data: { email: string; name: string; passwordHash: string },
  ) {
    return (tx ?? this.prisma).user.create({
      data,
      select: publicSelect,
    });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: publicSelect,
    });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      select: publicSelect,
    });
  }

  /** Возвращает null, если пользователя уже нет (P2025). */
  async updateProfile(id: string, data: { name: string }) {
    try {
      return await this.prisma.user.update({
        where: { id },
        data,
        select: publicSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        return null;
      }
      throw error;
    }
  }

  /** Только для серверной логики входа; не передавать результат в HTTP-ответ. */
  findForAuthenticationByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      select: { ...publicSelect, passwordHash: true },
    });
  }
}
