import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ContactsService } from './contacts.service.js';

const target = {
  id: 'u2',
  username: 'omar',
  displayName: 'Omar',
  about: 'secret bio',
  avatarColor: 'blue',
  presencePreference: 'online',
  lastSeenAt: null,
  lastSeenVisibility: 'everyone',
  contactRequestsFrom: 'everyone',
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

// A fake Prisma where `rows` decides what my row and their row are.
function setup(rows: { mine?: string; theirs?: string } = {}, user = target) {
  const row = (status?: string) =>
    status ? { userId: 'x', status, since: new Date() } : null;
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue(user),
      findMany: vi.fn().mockResolvedValue([user, { ...user, id: 'u1' }]),
    },
    contact: {
      findUnique: vi
        .fn()
        .mockResolvedValueOnce(row(rows.mine))
        .mockResolvedValueOnce(row(rows.theirs)),
      create: vi.fn((args: { data: object }) => args.data),
    },
    $transaction: vi.fn((ops: unknown[]) => Promise.all(ops)),
  };
  const presence = {
    isOnline: vi.fn().mockResolvedValue(false),
    onlineAmong: vi.fn().mockResolvedValue(new Set()),
  };
  const realtime = { toUsers: vi.fn() };
  return {
    prisma,
    contacts: new ContactsService(
      prisma as never,
      presence as never,
      realtime as never,
    ),
  };
}

describe('ContactsService.sendRequest', () => {
  it('creates an outgoing row for me and an incoming row for them', async () => {
    const { prisma, contacts } = setup();
    const result = await contacts.sendRequest('u1', ' Omar ');
    expect(prisma.contact.create).toHaveBeenCalledTimes(2);
    expect(result.contact.status).toBe('outgoing');
    expect(result.user).not.toHaveProperty('email');
    expect(result.user.about).toBe(''); // not a friend yet: no bio
  });

  it('cannot add yourself', async () => {
    const { contacts } = setup({}, { ...target, id: 'u1' });
    await expect(contacts.sendRequest('u1', 'omar')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('when they blocked me, they look like an unknown user', async () => {
    const { contacts } = setup({ theirs: 'blocked' });
    await expect(contacts.sendRequest('u1', 'omar')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('duplicates are 409', async () => {
    await expect(
      setup({ mine: 'outgoing', theirs: 'incoming' }).contacts.sendRequest(
        'u1',
        'omar',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      setup({ mine: 'friend', theirs: 'friend' }).contacts.sendRequest(
        'u1',
        'omar',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('respects "nobody may send me requests"', async () => {
    const { contacts } = setup(
      {},
      { ...target, contactRequestsFrom: 'nobody' },
    );
    await expect(contacts.sendRequest('u1', 'omar')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
