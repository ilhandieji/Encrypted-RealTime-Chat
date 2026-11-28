import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { hashPassword } from './password.js';

// A unit test checks one class alone. We pass a fake Prisma (vi.fn) instead of a database.
const user = { id: 'u1', email: 'sara@example.com', name: 'Sara', image: null };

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
        name: 'S',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'sara@example.com' }, // lower-cased
    });
  });

  it('login returns the user without passwordHash', async () => {
    const { prisma, service } = setup();
    prisma.user.findUnique.mockResolvedValue({
      ...user,
      passwordHash: await hashPassword('password1'),
    });
    expect(
      await service.login({ email: user.email, password: 'password1' }),
    ).toEqual(user);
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
