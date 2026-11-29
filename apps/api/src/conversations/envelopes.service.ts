import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { toBase64url } from '../devices/base64url.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MAX_ENVELOPES_PER_FETCH } from './conversations.constants.js';
import { callerDevice } from './device-session.js';

/** The per-device mailbox: fetch waiting envelopes, then ack them (which deletes them). */
@Injectable()
export class EnvelopesService {
  private readonly logger = new Logger(EnvelopesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async fetch(sessionId: string) {
    const deviceId = await callerDevice(this.prisma, sessionId);
    const envelopes = await this.prisma.envelope.findMany({
      where: { recipientDeviceId: deviceId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_ENVELOPES_PER_FETCH,
    });
    return envelopes.map((e) => ({
      id: e.id,
      conversationId: e.conversationId,
      kind: e.kind,
      payload: toBase64url(e.payload),
      createdAt: e.createdAt.toISOString(),
    }));
  }

  // Delivered = gone. Only this device's own envelopes can be deleted.
  async ack(sessionId: string, ids: string[]) {
    const deviceId = await callerDevice(this.prisma, sessionId);
    const { count } = await this.prisma.envelope.deleteMany({
      where: { id: { in: ids }, recipientDeviceId: deviceId },
    });
    return { deleted: count };
  }

  // @Cron runs this on a schedule (needs ScheduleModule.forRoot() in AppModule).
  @Cron(CronExpression.EVERY_HOUR)
  async deleteExpired() {
    const { count } = await this.prisma.envelope.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    if (count) this.logger.log(`Deleted ${count} expired envelopes`);
  }
}
