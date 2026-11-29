import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';

/** The E2EE device of the calling browser (its session was linked in /devices). */
export async function callerDevice(
  prisma: PrismaService,
  sessionId: string,
): Promise<string> {
  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!session?.deviceId) {
    throw new ForbiddenException('This browser has no encryption keys yet');
  }
  return session.deviceId;
}
