import type { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import type { ServerOptions } from 'socket.io';
import { corsOrigins } from '../app.setup.js';

/**
 * How Nest creates the Socket.IO server: same CORS rules as the HTTP API, and, when
 * REDIS_URL is set, the Redis (Valkey) adapter, so an event emitted on one API instance
 * reaches sockets connected to another instance.
 */
export class RelayIoAdapter extends IoAdapter {
  private adapterConstructor?: ReturnType<typeof createAdapter>;

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const url = this.app.get(ConfigService).get<string>('REDIS_URL');
    if (!url) return;
    const pub = createClient({ url });
    const sub = pub.duplicate();
    await Promise.all([pub.connect(), sub.connect()]);
    this.adapterConstructor = createAdapter(pub, sub);
  }

  createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, {
      ...(options as ServerOptions),
      cors: {
        origin: corsOrigins(this.app.get(ConfigService)),
        credentials: true,
      },
      maxHttpBufferSize: 16 * 1024, // sockets only carry small events and typing signals
    });
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }
}
