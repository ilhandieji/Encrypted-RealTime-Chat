import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PresencePreference } from '../generated/prisma/enums.js';
import { isUniqueViolation } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdatePrivacyDto } from './dto/update-privacy.dto.js';
import type { UpdateProfileDto } from './dto/update-profile.dto.js';
import { toMe, toPrivacy, toPublicUser } from './user-views.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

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
    return toPrivacy(user);
  }

  // Never returns an email. Blocks are checked here from Phase 2 on.
  async findByUsername(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!user) throw new NotFoundException('No user with that username');
    return toPublicUser(user);
  }

  // Everything the web app needs on start. Contacts and conversations come in later phases;
  // message history never comes from the server (it lives on the device).
  async bootstrap(userId: string) {
    const user = await this.findOrThrow(userId);
    return {
      me: toMe(user),
      privacy: toPrivacy(user),
      users: [],
      contacts: [],
      chats: [],
      messages: [],
    };
  }
}
