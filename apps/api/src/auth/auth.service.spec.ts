import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { hashPassword } from './password.js';

// A unit test checks one class alone. We pass a fake Prisma (vi.fn) instead of a database.
const user = {
  id: 'u1',
  email: 'sara@example.com',
  username: 'sara',
  displayName: 'Sara',
  about: '',
  avatarColor: 'rose',
  passwordHash: null as string | null,
  presencePreference: 'online',
  lastSeenAt: null,
  readReceipts: true,
  lastSeenVisibility: 'everyone',
  contactRequestsFrom: 'everyone',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function setup() {
  const prisma = {
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    account: { findUnique: vi.fn() },
  };
  return { prisma, service: new AuthService(prisma as never) };
}

describe('AuthService', () => {
  it('register rejects an email that already exists', async () => {
    const { prisma, service } = setup();
    prisma.user.findUnique.mockResolvedValue(user);
    await expect(
      service.register({
        email: 'Sara@Example.com',
        password: 'password1',
        displayName: 'S',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'sara@example.com' }, // lower-cased
    });
  });

  it('login returns the own profile without passwordHash', async () => {
    const { prisma, service } = setup();
    prisma.user.findUnique.mockResolvedValue({
      ...user,
      passwordHash: await hashPassword('password1'),
    });
    const me = await service.login({
      email: user.email,
      password: 'password1',
    });
    expect(me).toMatchObject({ id: 'u1', email: user.email, username: 'sara' });
    expect(me).not.toHaveProperty('passwordHash');
  });

  it('login fails the same way for a wrong password and an unknown email', async () => {
    const { prisma, service } = setup();
    prisma.user.findUnique.mockResolvedValueOnce({
      ...user,
      passwordHash: await hashPassword('password1'),
    });
    await expect(
      service.login({ email: user.email, password: 'nope' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.login({ email: 'x@example.com', password: 'password1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('oauth refuses to link an unverified email to an existing user', async () => {
    const { prisma, service } = setup();
    prisma.account.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(user);
    await expect(
      service.oauth({
        provider: 'github',
        providerAccountId: '1',
        email: user.email,
        emailVerified: false,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
