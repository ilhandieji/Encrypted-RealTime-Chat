import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContactsService } from '../contacts/contacts.service.js';
import { fromBase64url } from '../devices/base64url.js';
import type { Conversation } from '../generated/prisma/client.js';
import { isUniqueViolation } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { toUserFor } from '../users/user-views.js';
import {
  ENVELOPE_TTL_MS,
  MAX_HANDSHAKE_BYTES,
  MAX_MESSAGE_BYTES,
} from './conversations.constants.js';
import { callerDevice } from './device-session.js';
import type { CommitDto } from './dto/commit.dto.js';
import type { CreateConversationDto } from './dto/create-conversation.dto.js';
import { MlsMessageValidator } from './mls-message-validator.js';

interface Caller {
  id: string;
  sessionId: string;
}

const expiresAt = () => new Date(Date.now() + ENVELOPE_TTL_MS);
const unique = (ids: string[]) => [...new Set(ids)];

function bytes(text: string, field: string, max: number) {
  const value = fromBase64url(text, field);
  if (value.length > max)
    throw new BadRequestException(`${field} is too large`);
  return value;
}

const view = (c: Conversation & { members: { userId: string }[] }) => ({
  id: c.id,
  kind: c.kind,
  groupId: c.groupId,
  epoch: Number(c.epoch),
  ownerId: c.ownerId,
  memberIds: c.members.map((m) => m.userId),
  createdAt: c.createdAt.toISOString(),
});

/**
 * The MLS delivery service. It knows who is in a conversation and which devices are in
 * its MLS group, orders commits by epoch, and stores one encrypted envelope per
 * recipient device. It never sees message content.
 */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contacts: ContactsService,
    private readonly mls: MlsMessageValidator,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(caller: Caller, dto: CreateConversationDto) {
    const deviceId = await callerDevice(this.prisma, caller.sessionId);
    const others = unique(dto.memberIds).filter((id) => id !== caller.id);
    if (others.length === 0)
      throw new BadRequestException('Add at least one person');
    if (dto.kind === 'direct' && others.length !== 1) {
      throw new BadRequestException(
        'A direct chat has exactly one other person',
      );
    }
    for (const userId of others) {
      const { mine, theirs } = await this.contacts.rows(caller.id, userId);
      if (mine?.status !== 'friend' || theirs?.status === 'blocked') {
        throw new ForbiddenException(
          'You can only start chats with your contacts',
        );
      }
    }
    const members = [caller.id, ...others];
    const directKey =
      dto.kind === 'direct' ? [...members].sort().join(':') : null;
    if (directKey) {
      const existing = await this.prisma.conversation.findUnique({
        where: { directKey },
      });
      if (existing) {
        throw new ConflictException({
          message: 'Chat already exists',
          conversationId: existing.id,
        });
      }
    }

    // Every welcomed device must be an active device of a member, and not mine-in-use.
    const welcomed = unique(dto.deviceIds).filter((id) => id !== deviceId);
    const valid = await this.prisma.device.count({
      where: { id: { in: welcomed }, userId: { in: members }, revokedAt: null },
    });
    if (valid !== welcomed.length)
      throw new BadRequestException('Unknown device in deviceIds');
    const welcome = bytes(dto.welcome, 'welcome', MAX_HANDSHAKE_BYTES);
    this.mls.check(welcome, { kind: 'welcome' });

    try {
      const conversation = await this.prisma.conversation.create({
        data: {
          kind: dto.kind,
          groupId: dto.groupId,
          epoch: BigInt(dto.epoch),
          ownerId: dto.kind === 'group' ? caller.id : null,
          directKey,
          members: { create: members.map((userId) => ({ userId })) },
          devices: {
            create: [deviceId, ...welcomed].map((id) => ({ deviceId: id })),
          },
          envelopes: {
            create: welcomed.map((id) => ({
              recipientDeviceId: id,
              kind: 'welcome' as const,
              payload: welcome,
              expiresAt: expiresAt(),
            })),
          },
        },
        include: { members: true },
      });
      // Push: the invited devices have a Welcome waiting; members' lists changed.
      this.realtime.toDevices(welcomed, 'envelopes');
      this.realtime.toUsers(others, 'conversations');
      return view(conversation);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Chat already exists');
      throw error;
    }
  }

  /** My conversations, plus the users in them as I may see them (never emails). */
  async list(userId: string) {
    const conversations = await this.prisma.conversation.findMany({
      where: { members: { some: { userId } } },
      include: { members: { include: { user: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const others = new Map(
      conversations.flatMap((c) =>
        c.members.map((m) => [m.userId, m.user] as const),
      ),
    );
    others.delete(userId);
    const users = await Promise.all(
      [...others.values()].map(async (user) => {
        const { mine } = await this.contacts.rows(userId, user.id);
        return toUserFor(
          user,
          mine?.status ?? null,
          await this.presence.isOnline(user.id),
        );
      }),
    );
    return { conversations: conversations.map(view), users };
  }

  private async requireMember(conversationId: string, userId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, members: { some: { userId } } },
      include: { members: true, devices: true },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  /** Which devices SHOULD be in the MLS group (members' active devices) and which are. */
  async devices(caller: Caller, conversationId: string) {
    const conversation = await this.requireMember(conversationId, caller.id);
    const active = await this.prisma.device.findMany({
      where: {
        userId: { in: conversation.members.map((m) => m.userId) },
        revokedAt: null,
      },
      select: { id: true, userId: true },
    });
    return {
      epoch: Number(conversation.epoch),
      desired: active.map((d) => ({ userId: d.userId, deviceId: d.id })),
      inGroup: conversation.devices.map((d) => d.deviceId),
    };
  }

  async commit(caller: Caller, conversationId: string, dto: CommitDto) {
    const deviceId = await callerDevice(this.prisma, caller.sessionId);
    const conversation = await this.requireMember(conversationId, caller.id);
    const inGroup = new Set(conversation.devices.map((d) => d.deviceId));
    if (!inGroup.has(deviceId))
      throw new ForbiddenException('This device is not in the group');

    const added = unique(dto.added);
    const removed = unique(dto.removed);
    if (
      added.some((id) => inGroup.has(id)) ||
      removed.some((id) => !inGroup.has(id) || id === deviceId)
    ) {
      throw new BadRequestException('added/removed do not match the group');
    }
    if (added.length) {
      const valid = await this.prisma.device.count({
        where: {
          id: { in: added },
          userId: { in: conversation.members.map((m) => m.userId) },
          revokedAt: null,
        },
      });
      if (valid !== added.length)
        throw new BadRequestException('Unknown device in added');
    }
    if (added.length > 0 !== !!dto.welcome) {
      throw new BadRequestException(
        'A Welcome is needed exactly when devices are added',
      );
    }

    const commit = bytes(dto.commit, 'commit', MAX_HANDSHAKE_BYTES);
    const epoch = BigInt(dto.epoch);
    this.mls.check(commit, {
      kind: 'commit',
      groupId: conversation.groupId,
      epoch,
    });
    const welcome = dto.welcome
      ? bytes(dto.welcome, 'welcome', MAX_HANDSHAKE_BYTES)
      : null;
    if (welcome) this.mls.check(welcome, { kind: 'welcome' });

    // Existing devices (not me, not the removed ones) must process the commit.
    const commitTo = [...inGroup].filter(
      (id) => id !== deviceId && !removed.includes(id),
    );

    await this.prisma.$transaction(async (tx) => {
      // Optimistic concurrency: only one commit per epoch wins. The loser gets 409,
      // fetches the winning commit from its envelopes and tries again.
      const { count } = await tx.conversation.updateMany({
        where: { id: conversation.id, epoch },
        data: { epoch: epoch + 1n },
      });
      if (count === 0)
        throw new ConflictException(
          'The group changed; fetch new messages and retry',
        );
      await tx.conversationDevice.deleteMany({
        where: { conversationId: conversation.id, deviceId: { in: removed } },
      });
      await tx.conversationDevice.createMany({
        data: added.map((id) => ({
          conversationId: conversation.id,
          deviceId: id,
        })),
      });
      await tx.envelope.createMany({
        data: [
          ...commitTo.map((id) => ({
            recipientDeviceId: id,
            conversationId: conversation.id,
            kind: 'commit' as const,
            payload: commit,
            expiresAt: expiresAt(),
          })),
          ...(welcome
            ? added.map((id) => ({
                recipientDeviceId: id,
                conversationId: conversation.id,
                kind: 'welcome' as const,
                payload: welcome,
                expiresAt: expiresAt(),
              }))
            : []),
        ],
      });
    });
    this.realtime.toDevices([...commitTo, ...added], 'envelopes');
    return { epoch: Number(epoch) + 1 };
  }

  /** Stores one copy of the encrypted message for every other device in the group. */
  async send(caller: Caller, conversationId: string, payloadText: string) {
    const deviceId = await callerDevice(this.prisma, caller.sessionId);
    const conversation = await this.requireMember(conversationId, caller.id);
    const recipients = conversation.devices.map((d) => d.deviceId);
    if (!recipients.includes(deviceId))
      throw new ForbiddenException('This device is not in the group');
    if (conversation.kind === 'direct') {
      const other = conversation.members.find((m) => m.userId !== caller.id);
      if (
        other &&
        (await this.contacts.isBlockedEitherWay(caller.id, other.userId))
      ) {
        throw new ForbiddenException('You cannot message this person');
      }
    }
    const payload = bytes(payloadText, 'payload', MAX_MESSAGE_BYTES);
    this.mls.check(payload, {
      kind: 'application',
      groupId: conversation.groupId,
    });

    const sentAt = new Date();
    await this.prisma.envelope.createMany({
      data: recipients
        .filter((id) => id !== deviceId)
        .map((id) => ({
          recipientDeviceId: id,
          conversationId: conversation.id,
          kind: 'application' as const,
          payload,
          createdAt: sentAt,
          expiresAt: expiresAt(),
        })),
    });
    this.realtime.toDevices(
      recipients.filter((id) => id !== deviceId),
      'envelopes',
    );
    return { sentAt: sentAt.toISOString() };
  }

  /** Leave a group. My devices stop receiving it; other members remove them from MLS. */
  async leave(caller: Caller, conversationId: string) {
    const conversation = await this.requireMember(conversationId, caller.id);
    if (conversation.kind === 'direct') {
      throw new BadRequestException(
        'Direct chats are deleted on your device only',
      );
    }
    const myDevices = (
      await this.prisma.device.findMany({
        where: { userId: caller.id },
        select: { id: true },
      })
    ).map((d) => d.id);
    await this.prisma.$transaction([
      this.prisma.conversationMember.delete({
        where: { conversationId_userId: { conversationId, userId: caller.id } },
      }),
      this.prisma.conversationDevice.deleteMany({
        where: { conversationId, deviceId: { in: myDevices } },
      }),
      this.prisma.envelope.deleteMany({
        where: { conversationId, recipientDeviceId: { in: myDevices } },
      }),
      // Hand ownership to the longest-standing remaining member.
      ...(conversation.ownerId === caller.id
        ? [
            this.prisma.conversation.update({
              where: { id: conversationId },
              data: {
                ownerId:
                  conversation.members
                    .filter((m) => m.userId !== caller.id)
                    .sort(
                      (a, b) => a.joinedAt.getTime() - b.joinedAt.getTime(),
                    )[0]?.userId ?? null,
              },
            }),
          ]
        : []),
    ]);
    if (conversation.members.length === 1) {
      await this.prisma.conversation.delete({ where: { id: conversationId } });
    }
    this.realtime.toUsers(
      conversation.members
        .map((m) => m.userId)
        .filter((id) => id !== caller.id),
      'conversations',
    );
  }
}
