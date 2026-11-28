import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  // Nest reads AppModule and creates every module, controller and service in it.
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // Every route starts with /api/v1 (for example /api/v1/health).
  app.setGlobalPrefix('api/v1');

  // CORS decides which websites may call this API from a browser.
  const origins = config.getOrThrow<string>('CORS_ORIGINS').split(',');
  app.enableCors({ origin: origins.map((o) => o.trim()), credentials: true });

  // A pipe checks or transforms incoming data before it reaches a controller.
  // whitelist drops unknown fields, forbidNonWhitelisted rejects them instead.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // On SIGTERM (Docker, Railway) Nest runs cleanup hooks such as onModuleDestroy.
  app.enableShutdownHooks();

  // Swagger builds an interactive page that lists every route at /api/docs.
  const docs = new DocumentBuilder()
    .setTitle('Relay API')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, docs));

  await app.listen(config.getOrThrow<number>('PORT'));
}

await bootstrap();
