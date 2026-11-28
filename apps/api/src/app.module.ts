import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { type Env, validateEnv } from './config/env.validation.js';
import { buildLoggerConfig } from './config/logger.config.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

// Root module: infrastructure only. Feature modules (auth, users, conversations,
// messages, ...) are implemented by the project owner.
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        buildLoggerConfig(config.get('NODE_ENV', { infer: true })),
    }),
    PrismaModule,
    HealthModule,
  ],
})
export class AppModule {}
