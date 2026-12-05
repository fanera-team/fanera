import { Test } from '@nestjs/testing';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  const user = {
    id: '019ac6a0-75bd-7653-beda-6fb26985a970',
    email: 'alice@fanera.local',
    name: 'Alice',
  };
  const repository = {
    create: vi.fn(),
    findById: vi.fn(),
    findByEmail: vi.fn(),
    findForAuthenticationByEmail: vi.fn(),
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
    expect(repository.create).toHaveBeenCalledWith(input);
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
      passwordHash: 'stored-hash',
    });

    await expect(
      service.findForAuthenticationByEmail(user.email),
    ).resolves.toEqual({ id: user.id, passwordHash: 'stored-hash' });
    expect(repository.findForAuthenticationByEmail).toHaveBeenCalledWith(
      user.email,
    );
  });

  it('различает отсутствие пароля и отсутствие пользователя при поиске для входа', async () => {
    repository.findForAuthenticationByEmail.mockResolvedValue({
      id: user.id,
      passwordHash: null,
    });

    await expect(
      service.findForAuthenticationByEmail(user.email),
    ).resolves.toEqual({
      id: user.id,
      passwordHash: null,
    });
    repository.findForAuthenticationByEmail.mockResolvedValue(null);
    await expect(
      service.findForAuthenticationByEmail('unknown@fanera.local'),
    ).resolves.toBeNull();
  });
});
