import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { AvatarColor } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toMe } from '../users/user-views.js';
import { generateUsername } from '../users/username.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { OAuthProfile } from './oauth/oauth-providers.js';
import { hashPassword, verifyPassword } from './password.js';

// What the auth routes return: the signed-in user's own profile (never passwordHash).
export type SignedInUser = ReturnType<typeof toMe>;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const COLORS = Object.values(AvatarColor);
const randomColor = () => COLORS[randomInt(COLORS.length)];

@Injectable()
export class AuthService {
  // PrismaModule is global, so PrismaService can be injected here without importing it.
  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterDto): Promise<SignedInUser> {
    const email = normalizeEmail(dto.email);
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('This email is already registered');
    }
    const user = await this.prisma.user.create({
      data: {
        email,
        username: await generateUsername(this.prisma, email),
        displayName: dto.displayName.trim(),
        avatarColor: randomColor(),
        passwordHash: await hashPassword(dto.password),
      },
    });
    return toMe(user);
  }

  async login(dto: LoginDto): Promise<SignedInUser> {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(dto.email) },
    });
    // Same message for "no such user", "OAuth-only user" and "wrong password",
    // so an attacker cannot learn which emails exist.
    const ok =
      !!user?.passwordHash &&
      (await verifyPassword(dto.password, user.passwordHash));
    if (!user || !ok) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return toMe(user);
  }

  async findById(id: string): Promise<SignedInUser> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return toMe(user);
  }

  // Called after GitHub/Google confirmed who the person is. Returns our own user,
  // creating it (and linking the provider account) on first sign-in.
  async oauth(dto: OAuthProfile & { provider: string }): Promise<SignedInUser> {
    const existing = await this.prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: dto.provider,
          providerAccountId: dto.providerAccountId,
        },
      },
      include: { user: true },
    });
    if (existing) return toMe(existing.user);

    const email = normalizeEmail(dto.email);
    const sameEmail = await this.prisma.user.findUnique({ where: { email } });
    // Linking by email is only safe if the provider verified that email;
    // otherwise someone could take over an account by claiming its address.
    if (sameEmail && !dto.emailVerified) {
      throw new ConflictException('This email belongs to another account');
    }

    const account = {
      provider: dto.provider,
      providerAccountId: dto.providerAccountId,
    };
    const user = sameEmail
      ? await this.prisma.user.update({
          where: { id: sameEmail.id },
          data: { accounts: { create: account } },
        })
      : await this.prisma.user.create({
          data: {
            email,
            username: await generateUsername(this.prisma, email),
            displayName: dto.name?.trim().slice(0, 40) || email.split('@')[0],
            avatarColor: randomColor(),
            accounts: { create: account },
          },
        });
    return toMe(user);
  }
}
