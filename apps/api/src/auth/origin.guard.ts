import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { corsOrigins } from '../app.setup.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF defence in depth (on top of SameSite cookies). Registered globally in AuthModule,
// so it runs before every route: a browser always sends `Origin` on a cross-site POST,
// and we reject it unless it is one of our own websites. Tools without a browser
// (curl, tests) send no Origin and are allowed; they cannot borrow a user's cookies.
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowed: Set<string>;

  constructor(config: ConfigService) {
    this.allowed = new Set(corsOrigins(config));
  }

  canActivate(context: ExecutionContext): boolean {
    // APP_GUARD also runs for WebSocket messages; their Origin is checked once, at
    // the handshake (RealtimeGateway.handleConnection).
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<Request>();
    const origin = request.headers.origin;
    if (SAFE_METHODS.has(request.method) || !origin) return true;
    if (this.allowed.has(origin)) return true;
    throw new ForbiddenException('Origin not allowed');
  }
}
