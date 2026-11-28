import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ACCESS_COOKIE } from './auth.constants.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

// The signed-in user attached to the request by AccessTokenGuard.
export interface AuthUser {
  id: string;
  sessionId: string;
}

export type AuthRequest = Request & { auth?: AuthUser };

// Put @UseGuards(AccessTokenGuard) on any route that needs a signed-in user.
// It checks the JWT signature/expiry AND that the session still exists, so
// "log out" and "log out everywhere" take effect immediately.
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const payload = await this.tokens.verifyAccess(
      request.cookies?.[ACCESS_COOKIE] as string | undefined,
    );
    if (!payload || !(await this.sessions.isActive(payload.sid))) {
      throw new UnauthorizedException();
    }
    request.auth = { id: payload.sub, sessionId: payload.sid };
    return true;
  }
}
