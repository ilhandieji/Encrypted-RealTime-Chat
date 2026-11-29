import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ContactsModule } from './contacts/contacts.module.js';
import { ConversationsModule } from './conversations/conversations.module.js';
import { DevicesModule } from './devices/devices.module.js';
import { AuthModule } from './auth/auth.module.js';
import { validateEnv } from './config/env.validation.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { UsersModule } from './users/users.module.js';

// A module groups related code. AppModule is the root: Nest starts here and follows
// `imports` to find everything else. Each new feature (auth, users, chats...) gets
// its own module and is added to this list.
@Module({
  imports: [
    // Reads .env, validates it, and lets any class inject ConfigService (isGlobal).
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    // Socket.IO gateway, presence and event pushing (global).
    RealtimeModule,
    HealthModule,
    AuthModule,
    UsersModule,
    ContactsModule,
    DevicesModule,
    ConversationsModule,
    // Turns on @Cron jobs (e.g. deleting expired envelopes).
    ScheduleModule.forRoot(),
  ],
})
export class AppModule {}
