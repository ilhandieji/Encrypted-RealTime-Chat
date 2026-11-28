import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  AUTH_COOKIE_PATH,
  OAUTH_COOKIE,
  OAUTH_COOKIE_TTL_MS,
  REFRESH_COOKIE,
  REFRESH_TOKEN_TTL_MS,
  SESSION_COOKIE,
} from './auth.constants.js';

// Writes and clears the auth cookies. Every cookie is httpOnly: page JavaScript can
// never read it, so an XSS bug cannot steal a token.
@Injectable()
export class AuthCookies {
  constructor(private readonly config: ConfigService) {}

  private base(path: string): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax', // not sent on cross-site POSTs (CSRF protection)
      secure: this.config.get('NODE_ENV') === 'production', // HTTPS only in production
      domain: this.config.get<string>('COOKIE_DOMAIN') || undefined,
      path,
    };
  }

  setSession(res: Response, tokens: { access: string; refresh: string }) {
    res.cookie(ACCESS_COOKIE, tokens.access, {
      ...this.base('/'),
      maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
    });
    res.cookie(REFRESH_COOKIE, tokens.refresh, {
      ...this.base(AUTH_COOKIE_PATH),
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
    res.cookie(SESSION_COOKIE, '1', {
      ...this.base('/'),
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
  }

  clearSession(res: Response) {
    res.clearCookie(ACCESS_COOKIE, this.base('/'));
    res.clearCookie(REFRESH_COOKIE, this.base(AUTH_COOKIE_PATH));
    res.clearCookie(SESSION_COOKIE, this.base('/'));
  }

  setOAuth(res: Response, value: string) {
    res.cookie(OAUTH_COOKIE, value, {
      ...this.base(AUTH_COOKIE_PATH),
      maxAge: OAUTH_COOKIE_TTL_MS,
    });
  }

  clearOAuth(res: Response) {
    res.clearCookie(OAUTH_COOKIE, this.base(AUTH_COOKIE_PATH));
  }
}
