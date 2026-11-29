import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ContactsService } from '../contacts/contacts.service.js';
import type { Device } from '../generated/prisma/client.js';
import { isUniqueViolation } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { deviceRoom, RealtimeService } from '../realtime/realtime.service.js';
import { fromBase64url, toBase64url } from './base64url.js';
import {
  ATTACH_MAX_AGE_MS,
  attachMessage,
  MAX_DEVICES_PER_USER,
  MAX_KEY_PACKAGES_PER_DEVICE,
} from './devices.constants.js';
import type { AttachDeviceDto } from './dto/attach-device.dto.js';
import type { RegisterDeviceDto } from './dto/register-device.dto.js';
import type { UploadKeyPackagesDto } from './dto/upload-key-packages.dto.js';
import { KeyPackageValidator } from './key-package-validator.js';

interface Caller {
  id: string; // user id
  sessionId: string;
}

// What another user may see about a device: enough to verify safety numbers.
const toPublicDevice = (device: Device) => ({
  id: device.id,
  signaturePublicKey: toBase64url(device.signaturePublicKey),
  createdAt: device.createdAt.toISOString(),
});

/** The MLS "directory": devices, their public keys and their KeyPackages. */
@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contacts: ContactsService,
    private readonly validator: KeyPackageValidator,
    private readonly realtime: RealtimeService,
  ) {}

  private active = (userId: string) => ({ userId, revokedAt: null });

  async register(caller: Caller, dto: RegisterDeviceDto) {
    const count = await this.prisma.device.count({
      where: this.active(caller.id),
    });
    if (count >= MAX_DEVICES_PER_USER) {
      throw new ConflictException(
        'Too many devices. Remove one in Settings first.',
      );
    }
    try {
      const device = await this.prisma.device.create({
        data: {
          userId: caller.id,
          name: dto.name.trim(),
          signaturePublicKey: fromBase64url(
            dto.signaturePublicKey,
            'signaturePublicKey',
          ),
          // This browser's session now belongs to the device: revoking the device signs it out.
          sessions: { connect: { id: caller.sessionId } },
        },
      });
      return { ...toPublicDevice(device), name: device.name };
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Key already registered');
      throw error;
    }
  }

  // After signing in again on a browser that already has a device: link this new
  // session to it, but only if the browser proves it still holds the device's key.
  async attach(caller: Caller, deviceId: string, dto: AttachDeviceDto) {
    const device = await this.findOwn(caller.id, deviceId);
    if (Math.abs(Date.now() - dto.timestamp) > ATTACH_MAX_AGE_MS) {
      throw new UnauthorizedException('Signature expired');
    }
    const message = new TextEncoder().encode(
      attachMessage(caller.id, device.id, dto.timestamp),
    );
    const valid = await this.validator.verifySignature(
      device.signaturePublicKey,
      message,
      fromBase64url(dto.signature, 'signature'),
    );
    if (!valid) throw new UnauthorizedException('Bad signature');
    await this.prisma.$transaction([
      this.prisma.session.update({
        where: { id: caller.sessionId },
        data: { deviceId: device.id },
      }),
      this.prisma.device.update({
        where: { id: device.id },
        data: { lastSeenAt: new Date() },
      }),
    ]);
  }

  // My devices, with how many KeyPackages each has left (the app tops them up).
  async list(caller: Caller) {
    const [devices, session] = await Promise.all([
      this.prisma.device.findMany({
        where: this.active(caller.id),
        orderBy: { createdAt: 'asc' },
        include: {
          _count: { select: { keyPackages: { where: { lastResort: false } } } },
          keyPackages: { where: { lastResort: true }, select: { id: true } },
        },
      }),
      this.prisma.session.findUnique({ where: { id: caller.sessionId } }),
    ]);
    return devices.map((device) => ({
      ...toPublicDevice(device),
      name: device.name,
      lastSeenAt: device.lastSeenAt.toISOString(),
      current: device.id === session?.deviceId,
      keyPackageCount: device._count.keyPackages,
      hasLastResort: device.keyPackages.length > 0,
    }));
  }

  // Signs the device out everywhere and deletes its KeyPackages. The device row stays
  // (marked revoked) so its key can never be registered again.
  async revoke(caller: Caller, deviceId: string) {
    const device = await this.findOwn(caller.id, deviceId);
    await this.prisma.$transaction([
      this.prisma.device.update({
        where: { id: device.id },
        data: { revokedAt: new Date() },
      }),
      this.prisma.keyPackage.deleteMany({ where: { deviceId: device.id } }),
      this.prisma.session.deleteMany({ where: { deviceId: device.id } }),
      // It leaves every MLS group's routing and its undelivered envelopes are dropped.
      this.prisma.conversationDevice.deleteMany({
        where: { deviceId: device.id },
      }),
      this.prisma.envelope.deleteMany({
        where: { recipientDeviceId: device.id },
      }),
    ]);
    this.realtime.disconnect(deviceRoom(device.id));
  }

  async uploadKeyPackages(
    caller: Caller,
    deviceId: string,
    dto: UploadKeyPackagesDto,
  ) {
    const device = await this.findOwn(caller.id, deviceId);
    // Only the device itself may publish keys for itself.
    const session = await this.prisma.session.findUnique({
      where: { id: caller.sessionId },
    });
    if (session?.deviceId !== device.id) {
      throw new ForbiddenException('Only this device can upload its keys');
    }

    const owner = {
      userId: caller.id,
      deviceId: device.id,
      signaturePublicKey: device.signaturePublicKey,
    };
    const packages = dto.keyPackages.map((text) =>
      fromBase64url(text, 'keyPackage'),
    );
    const lastResort = dto.lastResort
      ? fromBase64url(dto.lastResort, 'lastResort')
      : null;
    for (const bytes of lastResort ? [...packages, lastResort] : packages) {
      await this.validator.validate(bytes, owner);
    }

    const existing = await this.prisma.keyPackage.count({
      where: { deviceId: device.id, lastResort: false },
    });
    if (existing + packages.length > MAX_KEY_PACKAGES_PER_DEVICE) {
      throw new ConflictException(
        `At most ${MAX_KEY_PACKAGES_PER_DEVICE} KeyPackages per device`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.keyPackage.createMany({
        data: packages.map((data) => ({ deviceId: device.id, data })),
      }),
      ...(lastResort
        ? [
            this.prisma.keyPackage.deleteMany({
              where: { deviceId: device.id, lastResort: true },
            }),
            this.prisma.keyPackage.create({
              data: { deviceId: device.id, data: lastResort, lastResort: true },
            }),
          ]
        : []),
      this.prisma.device.update({
        where: { id: device.id },
        data: { lastSeenAt: new Date() },
      }),
    ]);
    return { keyPackageCount: existing + packages.length };
  }

  /** Another user's active devices, for safety numbers. Friends (and yourself) only. */
  async devicesOf(meId: string, userId: string) {
    await this.requireFriendOrSelf(meId, userId);
    const devices = await this.prisma.device.findMany({
      where: this.active(userId),
      orderBy: { createdAt: 'asc' },
    });
    return devices.map(toPublicDevice);
  }

  /**
   * One KeyPackage per active device of `userId`, used to add them to a conversation.
   * One-time packages are deleted as they are handed out; when a device has none
   * left, its last-resort package is returned (and kept).
   */
  async claim(meId: string, userId: string, onlyDeviceIds?: string[]) {
    await this.requireFriendOrSelf(meId, userId);
    const devices = await this.prisma.device.findMany({
      where: {
        ...this.active(userId),
        ...(onlyDeviceIds ? { id: { in: onlyDeviceIds } } : {}),
      },
    });
    const claimed: Array<{ deviceId: string; keyPackage: string }> = [];
    for (const device of devices) {
      const data = await this.claimOne(device.id);
      if (data)
        claimed.push({ deviceId: device.id, keyPackage: toBase64url(data) });
    }
    return claimed;
  }

  private async claimOne(deviceId: string): Promise<Uint8Array | null> {
    // Two people may claim at the same moment; deleting inside a transaction means
    // only one of them gets each one-time package. On a lost race we simply try again.
    for (let attempt = 0; attempt < 3; attempt++) {
      const oneTime = await this.prisma.keyPackage.findFirst({
        where: { deviceId, lastResort: false },
        orderBy: { createdAt: 'asc' },
      });
      if (!oneTime) break;
      const { count } = await this.prisma.keyPackage.deleteMany({
        where: { id: oneTime.id },
      });
      if (count === 1) return oneTime.data;
    }
    const lastResort = await this.prisma.keyPackage.findFirst({
      where: { deviceId, lastResort: true },
    });
    return lastResort?.data ?? null;
  }

  private async findOwn(userId: string, deviceId: string) {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, ...this.active(userId) },
    });
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }

  // Yourself, a friend, or someone you share a conversation with (a group member
  // added by someone else). Anyone else: behave as if the user does not exist.
  private async requireFriendOrSelf(meId: string, userId: string) {
    if (meId === userId) return;
    const { mine, theirs } = await this.contacts.rows(meId, userId);
    if (mine?.status === 'blocked' || theirs?.status === 'blocked') {
      throw new NotFoundException('User not found');
    }
    if (mine?.status === 'friend') return;
    const shared = await this.prisma.conversation.count({
      where: {
        AND: [
          { members: { some: { userId: meId } } },
          { members: { some: { userId } } },
        ],
      },
    });
    if (!shared) throw new NotFoundException('User not found');
  }
}
