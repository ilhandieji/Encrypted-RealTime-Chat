import { UnauthorizedException } from '@nestjs/common';
import { REUSE_GRACE_MS } from './auth.constants.js';
import { SessionService } from './session.service.js';

const future = () => new Date(Date.now() + 60_000);

function setup() {
  const prisma = {
    session: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
  };
  return { prisma, sessions: new SessionService(prisma as never) };
}

describe('SessionService', () => {
  it('create stores only a hash of the refresh token', async () => {
    const { prisma, sessions } = setup();
    prisma.session.create.mockResolvedValue({ id: 's1' });
    const issued = await sessions.create('u1', {});
    const stored = prisma.session.create.mock.calls[0][0].data.refreshHash;
    expect(issued.refreshToken).toBeTruthy();
    expect(stored).not.toBe(issued.refreshToken);
  });

  it('rotate returns a new token and keeps the old hash as previousHash', async () => {
    const { prisma, sessions } = setup();
    prisma.session.findUnique.mockResolvedValue({
      id: 's1',
      userId: 'u1',
      expiresAt: future(),
    });
    prisma.session.updateMany.mockResolvedValue({ count: 1 });
    const result = await sessions.rotate('old-token', {});
    expect(result).toMatchObject({ sessionId: 's1', userId: 'u1' });
    expect(result.refreshToken).not.toBe('old-token');
    const { data } = prisma.session.updateMany.mock.calls[0][0];
    expect(data.previousHash).toBeTruthy();
    expect(data.refreshHash).not.toBe(data.previousHash);
  });

  it('a reused old token after the grace period signs the user out everywhere', async () => {
    const { prisma, sessions } = setup();
    prisma.session.findUnique
      .mockResolvedValueOnce(null) // not a current token
      .mockResolvedValueOnce({
        userId: 'u1',
        rotatedAt: new Date(Date.now() - REUSE_GRACE_MS - 1000),
      });
    await expect(sessions.rotate('stolen', {})).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('a reused token inside the grace period (two tabs) is only rejected', async () => {
    const { prisma, sessions } = setup();
    prisma.session.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ userId: 'u1', rotatedAt: new Date() });
    await expect(sessions.rotate('race', {})).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
  });

  it('an expired session is deleted', async () => {
    const { prisma, sessions } = setup();
    prisma.session.findUnique.mockResolvedValue({
      id: 's1',
      userId: 'u1',
      expiresAt: new Date(Date.now() - 1),
    });
    await expect(sessions.rotate('t', {})).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.session.delete).toHaveBeenCalledWith({ where: { id: 's1' } });
  });
});
