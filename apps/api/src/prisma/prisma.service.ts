import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import type { Env } from '../config/env.validation.js';
import { PrismaClient } from '../generated/prisma/client.js';

// The single PrismaClient instance of the API. Prisma v7 talks to PostgreSQL
// through a driver adapter (node-postgres `pg`) instead of a bundled engine.
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService<Env, true>) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get('DATABASE_URL', { infer: true }),
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  // Called on shutdown (enableShutdownHooks) so pool connections are released cleanly.
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
