import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import type { ContactStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toContact, toUserFor } from '../users/user-views.js';

const NOT_FOUND = 'No user with that username';

/**
 * Discord-style friends. Every relationship is two rows (see the Contact model):
 * whenever one side changes, the other side changes in the same transaction.
 */
@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  // My row and their row for a pair of users (either may be null).
  async rows(meId: string, otherId: string) {
    const [mine, theirs] = await Promise.all([
      this.prisma.contact.findUnique({
        where: { ownerId_userId: { ownerId: meId, userId: otherId } },
      }),
      this.prisma.contact.findUnique({
        where: { ownerId_userId: { ownerId: otherId, userId: meId } },
      }),
    ]);
    return { mine, theirs };
  }

  /** True when either user blocked the other. Used to hide people from each other. */
  async isBlockedEitherWay(meId: string, otherId: string) {
    const { mine, theirs } = await this.rows(meId, otherId);
    return mine?.status === 'blocked' || theirs?.status === 'blocked';
  }

  async list(meId: string) {
    const rows = await this.prisma.contact.findMany({
      where: { ownerId: meId },
      include: { user: true },
      orderBy: { since: 'desc' },
    });
    return {
      contacts: rows.map(toContact),
      users: rows.map((row) => toUserFor(row.user, row.status)),
    };
  }

  // The result every mutation returns: my row + the other user as I may see them.
  private result(
    row: { userId: string; status: ContactStatus; since: Date },
    user: User,
  ) {
    return { contact: toContact(row), user: toUserFor(user, row.status) };
  }

  private async findUser(where: { id: string } | { username: string }) {
    const user = await this.prisma.user.findUnique({ where });
    if (!user) throw new NotFoundException(NOT_FOUND);
    return user;
  }

  async sendRequest(meId: string, rawUsername: string) {
    // "@sara" and "Sara" both mean the username "sara".
    const username = rawUsername.trim().replace(/^@/, '').toLowerCase();
    const target = await this.findUser({ username });
    if (target.id === meId)
      throw new BadRequestException('You cannot add yourself');

    const { mine, theirs } = await this.rows(meId, target.id);
    // Never reveal that someone blocked you: it looks like the user does not exist.
    if (theirs?.status === 'blocked') throw new NotFoundException(NOT_FOUND);
    if (mine?.status === 'blocked')
      throw new ConflictException('Unblock this user first');
    if (mine?.status === 'friend')
      throw new ConflictException('You are already contacts');
    if (mine?.status === 'outgoing')
      throw new ConflictException('Request already sent');
    // They already asked me: sending a request back means "yes".
    if (mine?.status === 'incoming') return this.accept(meId, target.id);
    if (target.contactRequestsFrom === 'nobody') {
      throw new ForbiddenException(
        'This user does not accept contact requests',
      );
    }

    const since = new Date();
    const [row] = await this.prisma.$transaction([
      this.prisma.contact.create({
        data: { ownerId: meId, userId: target.id, status: 'outgoing', since },
      }),
      this.prisma.contact.create({
        data: { ownerId: target.id, userId: meId, status: 'incoming', since },
      }),
    ]);
    return this.result(row, target);
  }

  async accept(meId: string, otherId: string) {
    const { mine } = await this.rows(meId, otherId);
    if (mine?.status !== 'incoming')
      throw new NotFoundException('No request from this user');
    const since = new Date();
    const [row] = await this.prisma.$transaction([
      this.prisma.contact.update({
        where: { ownerId_userId: { ownerId: meId, userId: otherId } },
        data: { status: 'friend', since },
      }),
      this.prisma.contact.update({
        where: { ownerId_userId: { ownerId: otherId, userId: meId } },
        data: { status: 'friend', since },
      }),
    ]);
    return this.result(row, await this.findUser({ id: otherId }));
  }

  async decline(meId: string, otherId: string) {
    const { mine } = await this.rows(meId, otherId);
    if (mine?.status !== 'incoming')
      throw new NotFoundException('No request from this user');
    await this.deletePair(meId, otherId);
  }

  // Remove a friend, or cancel a request I sent.
  async remove(meId: string, otherId: string) {
    const { mine } = await this.rows(meId, otherId);
    if (mine?.status !== 'friend' && mine?.status !== 'outgoing') {
      throw new NotFoundException('Not in your contacts');
    }
    await this.deletePair(meId, otherId);
  }

  async block(meId: string, otherId: string) {
    if (otherId === meId)
      throw new BadRequestException('You cannot block yourself');
    const target = await this.findUser({ id: otherId });
    const since = new Date();
    const [row] = await this.prisma.$transaction([
      this.prisma.contact.upsert({
        where: { ownerId_userId: { ownerId: meId, userId: otherId } },
        create: { ownerId: meId, userId: otherId, status: 'blocked', since },
        update: { status: 'blocked', since },
      }),
      // Their side of the friendship/request disappears (unless they blocked me too).
      this.prisma.contact.deleteMany({
        where: { ownerId: otherId, userId: meId, status: { not: 'blocked' } },
      }),
    ]);
    return this.result(row, target);
  }

  async unblock(meId: string, otherId: string) {
    const { count } = await this.prisma.contact.deleteMany({
      where: { ownerId: meId, userId: otherId, status: 'blocked' },
    });
    if (count === 0) throw new NotFoundException('This user is not blocked');
  }

  // Deletes both rows of a non-blocked relationship.
  private async deletePair(meId: string, otherId: string) {
    await this.prisma.contact.deleteMany({
      where: {
        status: { not: 'blocked' },
        OR: [
          { ownerId: meId, userId: otherId },
          { ownerId: otherId, userId: meId },
        ],
      },
    });
  }
}
