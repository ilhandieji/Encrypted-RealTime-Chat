import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';

type Redis = ReturnType<typeof createClient>;

// A socket counts as connected while its instance refreshes it (see heartbeat()).
// If an API instance crashes, its sockets simply stop being fresh after this time.
export const PRESENCE_HEARTBEAT_MS = 30_000;
const FRESH_MS = 3 * PRESENCE_HEARTBEAT_MS;

/**
 * Who is connected right now. Each open socket is stored with a timestamp in a sorted
 * set per user, in Valkey (REDIS_URL) so several API instances agree; without
 * REDIS_URL an in-memory map is used (fine for one instance in development).
 */
@Injectable()
export class PresenceService implements OnModuleDestroy {
  private readonly logger = new Logger(PresenceService.name);
  private readonly memory = new Map<string, Set<string>>();
  private redis: Promise<Redis | null>;

  constructor(config: ConfigService) {
    const url = config.get<string>('REDIS_URL');
    this.redis = url
      ? createClient({ url })
          .on('error', (error: Error) =>
            this.logger.warn(`Valkey: ${error.message}`),
          )
          .connect()
          .catch((error: Error) => {
            this.logger.warn(
              `Valkey unavailable, presence is per instance: ${error.message}`,
            );
            return null;
          })
      : Promise.resolve(null);
  }

  private key = (userId: string) => `presence:${userId}`;

  // Sockets refreshed recently enough; older entries are cleaned up on the way.
  private async freshCount(redis: Redis, userId: string) {
    const key = this.key(userId);
    await redis.zRemRangeByScore(key, 0, Date.now() - FRESH_MS);
    return redis.zCard(key);
  }

  /** Returns true if this is the user's first open socket (they just came online). */
  async add(userId: string, socketId: string): Promise<boolean> {
    const redis = await this.redis;
    if (redis) {
      await redis.zAdd(this.key(userId), {
        score: Date.now(),
        value: socketId,
      });
      return (await this.freshCount(redis, userId)) === 1;
    }
    const sockets = this.memory.get(userId) ?? new Set();
    sockets.add(socketId);
    this.memory.set(userId, sockets);
    return sockets.size === 1;
  }

  /** Returns true if that was the user's last open socket (they just went offline). */
  async remove(userId: string, socketId: string): Promise<boolean> {
    const redis = await this.redis;
    if (redis) {
      await redis.zRem(this.key(userId), socketId);
      return (await this.freshCount(redis, userId)) === 0;
    }
    const sockets = this.memory.get(userId);
    sockets?.delete(socketId);
    return !sockets?.size;
  }

  async isOnline(userId: string): Promise<boolean> {
    const redis = await this.redis;
    if (redis) return (await this.freshCount(redis, userId)) > 0;
    return !!this.memory.get(userId)?.size;
  }

  /** Called every PRESENCE_HEARTBEAT_MS for each socket connected to this instance. */
  async heartbeat(sockets: Array<{ userId: string; socketId: string }>) {
    const redis = await this.redis;
    if (!redis) return;
    await Promise.all(
      sockets.map(({ userId, socketId }) =>
        redis.zAdd(this.key(userId), { score: Date.now(), value: socketId }),
      ),
    );
  }

  async onlineAmong(userIds: string[]): Promise<Set<string>> {
    const online = await Promise.all(
      userIds.map(async (id) => [id, await this.isOnline(id)] as const),
    );
    return new Set(online.filter(([, yes]) => yes).map(([id]) => id));
  }

  async onModuleDestroy() {
    await (await this.redis)?.quit().catch(() => undefined);
  }
}
