import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { generateUsername } from './username.js';
import { UsersService } from './users.service.js';

const user = {
  id: 'u1',
  email: 'sara@example.com',
  username: 'sara',
  displayName: 'Sara',
  about: 'hi',
  avatarColor: 'rose',
  passwordHash: 'x',
  presencePreference: 'invisible',
  lastSeenAt: null,
  readReceipts: true,
  lastSeenVisibility: 'contacts',
  contactRequestsFrom: 'everyone',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function setup(blocked = false) {
  const prisma = { user: { findUnique: vi.fn(), update: vi.fn() } };
  const contacts = {
    isBlockedEitherWay: vi.fn().mockResolvedValue(blocked),
    rows: vi.fn().mockResolvedValue({ mine: null, theirs: null }),
  };
  return {
    prisma,
    users: new UsersService(
      prisma as never,
      contacts as never,
      { isOnline: vi.fn().mockResolvedValue(false) } as never,
      { broadcast: vi.fn() } as never,
      { toUsers: vi.fn() } as never,
    ),
  };
}

describe('UsersService', () => {
  it('a taken username becomes 409', async () => {
    const { prisma, users } = setup();
    prisma.user.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      users.updateProfile('u1', { username: 'taken' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('getMe shows invisible as offline and never the password hash', async () => {
    const { prisma, users } = setup();
    prisma.user.findUnique.mockResolvedValue(user);
    const me = await users.getMe('u1');
    expect(me).toMatchObject({
      presence: 'offline',
      presencePreference: 'invisible',
    });
    expect(me).not.toHaveProperty('passwordHash');
  });

  it('a looked-up user has no email, bio or presence', async () => {
    const { prisma, users } = setup();
    prisma.user.findUnique.mockResolvedValue(user);
    const found = await users.findByUsername('me', 'SARA');
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { username: 'sara' },
    });
    expect(found).not.toHaveProperty('email');
    expect(found).toMatchObject({
      about: '',
      presence: 'offline',
      lastSeenAt: null,
    });
  });

  it('a blocked user looks like an unknown one (404)', async () => {
    const { prisma, users } = setup(true);
    prisma.user.findUnique.mockResolvedValue(user);
    await expect(users.findByUsername('me', 'sara')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('unknown username is 404', async () => {
    const { prisma, users } = setup();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(users.findByUsername('me', 'nobody')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('generateUsername', () => {
  const prisma = (taken: string[]) => ({
    user: {
      findUnique: vi.fn(({ where }: { where: { username: string } }) =>
        Promise.resolve(taken.includes(where.username) ? { id: 'x' } : null),
      ),
    },
  });

  it('uses the cleaned email name when free', async () => {
    expect(
      await generateUsername(prisma([]) as never, 'Sara.Kim+x@ex.com'),
    ).toBe('sara.kimx');
  });

  it('adds digits when taken and pads short names', async () => {
    expect(
      await generateUsername(prisma(['sara']) as never, 'sara@ex.com'),
    ).toMatch(/^sara\d{4}$/);
    expect(await generateUsername(prisma([]) as never, 'a@ex.com')).toBe(
      'usera',
    );
  });
});
