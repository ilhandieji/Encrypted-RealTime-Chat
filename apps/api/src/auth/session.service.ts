import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { REFRESH_TOKEN_TTL_MS, REUSE_GRACE_MS } from './auth.constants.js';

// Privacy-first: only the browser name for a device list, never the IP address.
export interface SessionMeta {
  userAgent?: string;
}

export interface IssuedSession {
  sessionId: string;
  userId: string;
  refreshToken: string;
}

// We store only a hash, so a leaked database does not contain usable refresh tokens.
const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const newRefreshToken = () => randomBytes(32).toString('base64url');
const expiresAt = () => new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

// One row per signed-in device. Handles create, rotate (with theft detection) and revoke.
@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, meta: SessionMeta): Promise<IssuedSession> {
    const refreshToken = newRefreshToken();
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshHash: sha256(refreshToken),
        expiresAt: expiresAt(),
        ...meta,
      },
    });
    return { sessionId: session.id, userId, refreshToken };
  }

  // Exchanges a refresh token for a new one. Each token works only once.
  async rotate(
    refreshToken: string,
    meta: SessionMeta,
  ): Promise<IssuedSession> {
    const hash = sha256(refreshToken);
    const session = await this.prisma.session.findUnique({
      where: { refreshHash: hash },
    });
    if (!session) return this.handleUnknownToken(hash);
    if (session.expiresAt < new Date()) {
      await this.prisma.session.delete({ where: { id: session.id } });
      throw new UnauthorizedException('Session expired');
    }

    const next = newRefreshToken();
    // updateMany with refreshHash in `where` is atomic: if another request rotated
    // this token a moment ago, count is 0 and this request loses.
    const { count } = await this.prisma.session.updateMany({
      where: { id: session.id, refreshHash: hash },
      data: {
        refreshHash: sha256(next),
        previousHash: hash,
        rotatedAt: new Date(),
        lastUsedAt: new Date(),
        expiresAt: expiresAt(),
        ...meta,
      },
    });
    if (count === 0) throw new UnauthorizedException();
    return {
      sessionId: session.id,
      userId: session.userId,
      refreshToken: next,
    };
  }

  // A token that is not current. If it is an old (already rotated) one, someone is
  // replaying it: unless this is the two-tabs race, sign the user out everywhere.
  private async handleUnknownToken(hash: string): Promise<never> {
    const rotated = await this.prisma.session.findUnique({
      where: { previousHash: hash },
    });
    if (rotated && Date.now() - rotated.rotatedAt.getTime() > REUSE_GRACE_MS) {
      await this.revokeAll(rotated.userId);
    }
    throw new UnauthorizedException();
  }

  async isActive(sessionId: string): Promise<boolean> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: { expiresAt: true },
    });
    return !!session && session.expiresAt > new Date();
  }

  /** Deletes the session of this refresh token and returns its id (or null). */
  async revokeByToken(refreshToken: string): Promise<string | null> {
    const session = await this.prisma.session.findUnique({
      where: { refreshHash: sha256(refreshToken) },
      select: { id: true },
    });
    if (!session) return null;
    await this.prisma.session.deleteMany({ where: { id: session.id } });
    return session.id;
  }

  async revokeAll(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }
}
