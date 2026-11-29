import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccessTokenGuard } from './access-token.guard.js';
import { AuthCookies } from './auth-cookies.js';
import { ACCESS_TOKEN_TTL_SECONDS } from './auth.constants.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { OAuthService } from './oauth/oauth.service.js';
import { OriginGuard } from './origin.guard.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    // registerAsync + useFactory: build the config at startup from ConfigService
    // (the secret comes from .env, so it cannot be a constant).
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: {
          expiresIn: ACCESS_TOKEN_TTL_SECONDS,
          algorithm: 'HS256',
        },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
    // At most 10 calls per minute per IP on routes that use ThrottlerGuard.
    // Skipped in automated tests (NODE_ENV=test), which sign up many users per minute.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 10 }],
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionService,
    TokenService,
    AuthCookies,
    OAuthService,
    AccessTokenGuard,
    // APP_GUARD makes OriginGuard run before every route of the whole app.
    { provide: APP_GUARD, useClass: OriginGuard },
  ],
  // Other modules (chats, messages, Socket.IO) import AuthModule to protect routes.
  exports: [AccessTokenGuard, TokenService, SessionService, AuthCookies],
})
export class AuthModule {}
