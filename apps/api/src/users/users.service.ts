import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContactsService } from '../contacts/contacts.service.js';
import type { PresencePreference } from '../generated/prisma/enums.js';
import { isUniqueViolation } from '../prisma/prisma-errors.js';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PresenceNotifier } from '../realtime/presence-notifier.js';
import { PresenceService } from '../realtime/presence.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { UpdatePrivacyDto } from './dto/update-privacy.dto.js';
import type { UpdateProfileDto } from './dto/update-profile.dto.js';
import { toMe, toPrivacy, toUserFor } from './user-views.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contacts: ContactsService,
    private readonly presence: PresenceService,
    private readonly presenceNotifier: PresenceNotifier,
    private readonly realtime: RealtimeService,
  ) {}

  /** My other tabs/devices get my new profile; my friends get the version they may see. */
  private async announce(user: User) {
    this.realtime.toUsers([user.id], 'me', toMe(user));
    const friends = await this.prisma.contact.findMany({
      where: { ownerId: user.id, status: 'friend' },
      select: { userId: true },
    });
    const online = await this.presence.isOnline(user.id);
    this.realtime.toUsers(
      friends.map((f) => f.userId),
      'user',
      toUserFor(user, 'friend', online),
    );
  }

  private async findOrThrow(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async getMe(userId: string) {
    return toMe(await this.findOrThrow(userId));
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: {
          displayName: dto.displayName?.trim(),
          username: dto.username,
          about: dto.about?.trim(),
          avatarColor: dto.avatarColor,
        },
      });
      await this.announce(user);
      return toMe(user);
    } catch (error) {
      // The database's unique index is the real check (two people can't race to one name).
      if (isUniqueViolation(error)) {
        throw new ConflictException('This username is taken');
      }
      throw error;
    }
  }

  async setPresence(userId: string, preference: PresencePreference) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { presencePreference: preference },
    });
    this.realtime.toUsers([userId], 'me', toMe(user));
    await this.presenceNotifier.broadcast(userId);
    return toMe(user);
  }

  async getPrivacy(userId: string) {
    return toPrivacy(await this.findOrThrow(userId));
  }

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        readReceipts: dto.readReceipts,
        lastSeenVisibility: dto.lastSeen,
        contactRequestsFrom: dto.contactRequests,
      },
    });
    // Last-seen visibility may have changed: re-send presence with the new rules.
    await this.presenceNotifier.broadcast(userId);
    return toPrivacy(user);
  }

  // Never returns an email. If either side blocked the other, the user "does not exist".
  async findByUsername(meId: string, username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!user || (await this.contacts.isBlockedEitherWay(meId, user.id))) {
      throw new NotFoundException('No user with that username');
    }
    const { mine } = await this.contacts.rows(meId, user.id);
    return toUserFor(
      user,
      mine?.status ?? null,
      await this.presence.isOnline(user.id),
    );
  }

  /**
   * "Download my data": everything the server stores about me. Messages are not
   * here because the server never has them; the web app adds this device's history.
   */
  async exportData(userId: string, sessionId: string) {
    const [user, contacts, devices, sessions, accounts, conversations] =
      await Promise.all([
        this.findOrThrow(userId),
        this.contacts.list(userId),
        this.prisma.device.findMany({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.session.findMany({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.account.findMany({
          where: { userId },
          select: { provider: true, createdAt: true },
        }),
        this.prisma.conversation.findMany({
          where: { members: { some: { userId } } },
          include: { members: { select: { userId: true, joinedAt: true } } },
        }),
      ]);
    return {
      exportedAt: new Date().toISOString(),
      note: 'This is all the Relay server stores about you. Messages are end-to-end encrypted and never stored on the server.',
      profile: toMe(user),
      privacy: toPrivacy(user),
      contacts: contacts.contacts,
      linkedSignIns: accounts.map((a) => ({
        provider: a.provider,
        linkedAt: a.createdAt.toISOString(),
      })),
      devices: devices.map((d) => ({
        id: d.id,
        name: d.name,
        addedAt: d.createdAt.toISOString(),
        lastSeenAt: d.lastSeenAt.toISOString(),
        removedAt: d.revokedAt?.toISOString() ?? null,
      })),
      sessions: sessions.map((s) => ({
        browser: s.userAgent,
        signedInAt: s.createdAt.toISOString(),
        lastUsedAt: s.lastUsedAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        current: s.id === sessionId,
      })),
      conversations: conversations.map((c) => ({
        id: c.id,
        kind: c.kind,
        createdAt: c.createdAt.toISOString(),
        memberIds: c.members.map((m) => m.userId),
      })),
    };
  }

  // Everything the web app needs on start. Conversations come in Phase 4;
  // message history never comes from the server (it lives on the device).
  async bootstrap(userId: string) {
    const [user, { contacts, users }] = await Promise.all([
      this.findOrThrow(userId),
      this.contacts.list(userId),
    ]);
    return {
      me: toMe(user),
      privacy: toPrivacy(user),
      users,
      contacts,
      chats: [],
      messages: [],
    };
  }
}
