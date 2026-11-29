import { type INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { requestLogger } from './common/request-logger.js';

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

  // Security headers (HSTS, nosniff, no framing, no referrer…). The API only serves JSON,
  // so helmet's page-oriented CSP is off; Swagger's page is disabled in production.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  // Answers contain private data: browsers and proxies must not cache them.
  app.use(
    (
      _req: unknown,
      res: { setHeader(k: string, v: string): void },
      next: () => void,
    ) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    },
  );
  app.use(requestLogger);

  // Every route starts with /api/v1 (for example /api/v1/health).
  app.setGlobalPrefix('api/v1');

  // CORS decides which websites may call this API from a browser.
  // credentials: true lets the browser send our auth cookies with those calls.
  app.enableCors({ origin: corsOrigins(config), credentials: true });

  // Encrypted MLS data (a Welcome for a 50-device group with its ratchet tree) can be
  // a few hundred KB; the default JSON limit is 100 KB.
  (app as NestExpressApplication).useBodyParser('json', { limit: '1mb' });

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
