import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { configureApp } from './app.setup.js';
import { AppModule } from './app.module.js';
import { ACCESS_COOKIE } from './auth/auth.constants.js';
import { RelayIoAdapter } from './realtime/relay-io.adapter.js';

async function bootstrap() {
  // Nest reads AppModule and creates every module, controller and service in it.
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  // Prefix, CORS, cookies, validation (shared with the e2e tests).
  configureApp(app);

  // Socket.IO with our CORS rules and the Valkey adapter (several instances share events).
  const io = new RelayIoAdapter(app);
  await io.connectToRedis();
  app.useWebSocketAdapter(io);

  // In production the API runs behind proxies (Railway's edge, and Vercel when the web
  // app forwards /api/v1). Trusting that many hops makes request.ip the real client IP,
  // which the login rate limit needs. Default 1; see TRUST_PROXY_HOPS in deployment.md.
  if (config.get('NODE_ENV') === 'production')
    app.set('trust proxy', config.get<number>('TRUST_PROXY_HOPS') ?? 1);

  // On SIGTERM (Docker, Railway) Nest runs cleanup hooks such as onModuleDestroy.
  app.enableShutdownHooks();

  // Swagger builds an interactive page that lists every route at /api/docs.
  // Development only: in production it would just advertise the API surface.
  if (config.get('NODE_ENV') !== 'production') {
    const docs = new DocumentBuilder()
      .setTitle('Relay API')
      .setVersion('1.0')
      .addCookieAuth(ACCESS_COOKIE)
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, docs),
    );
  }

  await app.listen(config.getOrThrow<number>('PORT'));
}

await bootstrap();
