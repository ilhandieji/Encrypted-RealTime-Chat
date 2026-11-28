import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

// @Injectable marks a class that Nest can create and inject into other classes
// (a "provider"). Extending PrismaClient means later we can call things like
// this.prisma.user.findMany() from any service.
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  // ConfigService is injected for us because ConfigModule is global.
  constructor(config: ConfigService) {
    // Prisma 7 talks to PostgreSQL through the `pg` driver adapter.
    const connectionString = config.getOrThrow<string>('DATABASE_URL');
    super({ adapter: new PrismaPg({ connectionString }) });
  }

  // Lifecycle hooks: Nest calls these when the app starts and when it shuts down.
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
