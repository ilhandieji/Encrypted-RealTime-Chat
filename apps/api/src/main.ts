import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.validation.js';

const API_PREFIX = 'api/v1';
const SWAGGER_PATH = 'api/docs';

function setupSwagger(app: INestApplication): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Relay API').setVersion('1.0').build(),
  );
  SwaggerModule.setup(SWAGGER_PATH, app, document);
}

async function bootstrap(): Promise<void> {
  // bufferLogs: hold early logs until the pino logger is ready.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const origins = config
    .get('CORS_ORIGINS', { infer: true })
    .split(',')
    .map((origin) => origin.trim());

  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({ origin: origins, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  // Run onModuleDestroy / beforeApplicationShutdown hooks on SIGTERM (Railway, Docker).
  app.enableShutdownHooks();
  setupSwagger(app);

  await app.listen(config.get('PORT', { infer: true }));
}

await bootstrap();
