import { Test } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { UsersRepository } from '../users.repository.js';
import { UsersService } from '../users.service.js';
import { userFixture as user } from '../../__tests__/fixtures/user.fixture.js';

describe('UsersService', () => {
  const repository = {
    create: vi.fn(),
    findById: vi.fn(),
    findByEmail: vi.fn(),
    findForAuthenticationByEmail: vi.fn(),
    updateProfile: vi.fn(),
  };
  let service: UsersService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UsersRepository, useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  it('создаёт пользователя с хэшем, но возвращает только публичный профиль', async () => {
    const input = {
      email: user.email,
      name: user.name,
      passwordHash: 'stored-hash',
    };
    repository.create.mockResolvedValue({
      ...user,
      passwordHash: input.passwordHash,
    });

    await expect(service.create(input)).resolves.toEqual({
      ...user,
      avatarUrl: null,
    });
    expect(repository.create).toHaveBeenCalledWith(undefined, input);
  });

  it('обновляет имя и возвращает публичный профиль', async () => {
    repository.updateProfile.mockResolvedValue({ ...user, name: 'Новое' });

    await expect(
      service.updateProfile(user.id, { name: 'Новое' }),
    ).resolves.toEqual({ ...user, name: 'Новое', avatarUrl: null });
    expect(repository.updateProfile).toHaveBeenCalledWith(user.id, {
      name: 'Новое',
    });
  });

  it('возвращает null при обновлении, если пользователя нет', async () => {
    repository.updateProfile.mockResolvedValue(null);

    await expect(
      service.updateProfile(user.id, { name: 'Новое' }),
    ).resolves.toBeNull();
  });

  it('при пустом теле ничего не пишет и возвращает текущий профиль', async () => {
    repository.findById.mockResolvedValue(user);

    await expect(service.updateProfile(user.id, {})).resolves.toEqual({
      ...user,
      avatarUrl: null,
    });
    expect(repository.updateProfile).not.toHaveBeenCalled();
  });

  it('ищет по id и email без передачи хэша в публичный результат', async () => {
    repository.findById.mockResolvedValue({
      ...user,
      passwordHash: 'stored-hash',
    });
    repository.findByEmail.mockResolvedValue({
      ...user,
      passwordHash: 'stored-hash',
    });

    await expect(service.findById(user.id)).resolves.toEqual({
      ...user,
      avatarUrl: null,
    });
    await expect(service.findByEmail(user.email)).resolves.toEqual({
      ...user,
      avatarUrl: null,
    });
    expect(repository.findById).toHaveBeenCalledWith(user.id);
    expect(repository.findByEmail).toHaveBeenCalledWith(user.email);
  });

  it('возвращает null, если пользователь не найден', async () => {
    repository.findById.mockResolvedValue(null);
    repository.findByEmail.mockResolvedValue(null);

    await expect(service.findById(user.id)).resolves.toBeNull();
    await expect(service.findByEmail(user.email)).resolves.toBeNull();
  });

  it('отдаёт хэш только через отдельный метод для входа', async () => {
    repository.findForAuthenticationByEmail.mockResolvedValue({
      id: user.id,
      email: user.email,
      name: user.name,
      passwordHash: 'stored-hash',
    });

    await expect(
      service.findForAuthenticationByEmail(user.email),
    ).resolves.toEqual({
      user: { ...user, avatarUrl: null },
      passwordHash: 'stored-hash',
    });
    expect(repository.findForAuthenticationByEmail).toHaveBeenCalledWith(
      user.email,
    );
  });

  it('различает отсутствие пароля и отсутствие пользователя при поиске для входа', async () => {
    repository.findForAuthenticationByEmail.mockResolvedValue({
      id: user.id,
      email: user.email,
      name: user.name,
      passwordHash: null,
    });

    await expect(
      service.findForAuthenticationByEmail(user.email),
    ).resolves.toEqual({
      user: { ...user, avatarUrl: null },
      passwordHash: null,
    });
    repository.findForAuthenticationByEmail.mockResolvedValue(null);
    await expect(
      service.findForAuthenticationByEmail('unknown@fanera.local'),
    ).resolves.toBeNull();
  });

  it('превращает только конфликт уникальности email в 409', async () => {
    const adapterDuplicateEmail = new Prisma.PrismaClientKnownRequestError(
      'duplicate email from adapter-pg',
      {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: {
          modelName: 'User',
          driverAdapterError: {
            cause: { constraint: { index: 'users_email_key' } },
          },
        },
      },
    );
    repository.create.mockRejectedValueOnce(adapterDuplicateEmail);
    await expect(
      service.create({
        email: user.email,
        name: user.name,
        passwordHash: 'hash',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const otherConstraint = new Prisma.PrismaClientKnownRequestError(
      'duplicate id',
      {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['id'] },
      },
    );
    repository.create.mockRejectedValueOnce(otherConstraint);
    await expect(
      service.create({
        email: user.email,
        name: user.name,
        passwordHash: 'hash',
      }),
    ).rejects.toBe(otherConstraint);

    const otherAdapterConstraint = new Prisma.PrismaClientKnownRequestError(
      'duplicate session token',
      {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: {
          modelName: 'User',
          driverAdapterError: {
            cause: { constraint: { index: 'other_unique_key' } },
          },
        },
      },
    );
    repository.create.mockRejectedValueOnce(otherAdapterConstraint);
    await expect(
      service.create({
        email: user.email,
        name: user.name,
        passwordHash: 'hash',
      }),
    ).rejects.toBe(otherAdapterConstraint);

    const missingConstraint = new Prisma.PrismaClientKnownRequestError(
      'unique constraint without adapter index',
      {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { modelName: 'User' },
      },
    );
    repository.create.mockRejectedValueOnce(missingConstraint);
    await expect(
      service.create({
        email: user.email,
        name: user.name,
        passwordHash: 'hash',
      }),
    ).rejects.toBe(missingConstraint);

    const otherModel = new Prisma.PrismaClientKnownRequestError(
      'duplicate email on another model',
      {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: {
          modelName: 'Workspace',
          driverAdapterError: {
            cause: { constraint: { index: 'users_email_key' } },
          },
        },
      },
    );
    repository.create.mockRejectedValueOnce(otherModel);
    await expect(
      service.create({
        email: user.email,
        name: user.name,
        passwordHash: 'hash',
      }),
    ).rejects.toBe(otherModel);
  });
});
