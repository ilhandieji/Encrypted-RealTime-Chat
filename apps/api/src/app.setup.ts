import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';

// The browser origins allowed by CORS (and by OriginGuard for state-changing requests).
export const corsOrigins = (config: ConfigService) =>
  config
    .getOrThrow<string>('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim());

// Global app settings in ONE place, used by main.ts and by the e2e tests, so the tests
// run the app exactly like production (same prefix, CORS, cookies and validation).
export function configureApp(app: INestApplication) {
  const config = app.get(ConfigService);

  // Every route starts with /api/v1 (for example /api/v1/health).
  app.setGlobalPrefix('api/v1');

  // CORS decides which websites may call this API from a browser.
  // credentials: true lets the browser send our auth cookies with those calls.
  app.enableCors({ origin: corsOrigins(config), credentials: true });

  // Express middleware that fills request.cookies (we read the auth cookies from it).
  app.use(cookieParser());

  // A pipe checks or transforms incoming data before it reaches a controller.
  // whitelist drops unknown fields, forbidNonWhitelisted rejects them instead.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
