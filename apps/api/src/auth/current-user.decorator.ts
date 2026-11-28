import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthRequest, AuthUser } from './access-token.guard.js';

// A custom parameter decorator: `@CurrentUser() user: AuthUser` in a controller method
// gives the user that AccessTokenGuard attached to the request.
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | undefined =>
    context.switchToHttp().getRequest<AuthRequest>().auth,
);
