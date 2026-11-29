import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PresenceService } from './presence.service.js';
import { RealtimeService } from './realtime.service.js';

type Presence = 'online' | 'away' | 'dnd' | 'offline';

/**
 * Tells a user's friends when they come online, change status or go offline,
 * respecting "invisible" and the "last seen" privacy setting. Strangers get nothing.
 */
@Injectable()
export class PresenceNotifier {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
  ) {}

  async connected(userId: string, socketId: string) {
    if (await this.presence.add(userId, socketId)) await this.broadcast(userId);
  }

  async disconnected(userId: string, socketId: string) {
    if (!(await this.presence.remove(userId, socketId))) return;
    await this.prisma.user
      .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
    await this.broadcast(userId);
  }

  /** Sends the user's current presence to their friends (also after a status change). */
  async broadcast(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        contacts: { where: { status: 'friend' }, select: { userId: true } },
      },
    });
    if (!user) return;
    const online = await this.presence.isOnline(userId);
    const presence: Presence =
      !online || user.presencePreference === 'invisible'
        ? 'offline'
        : user.presencePreference;
    const lastSeenAt =
      user.lastSeenVisibility === 'nobody'
        ? null
        : (user.lastSeenAt?.toISOString() ?? null);
    this.realtime.toUsers(
      user.contacts.map((c) => c.userId),
      'presence',
      { userId, presence, lastSeenAt },
    );
  }
}
