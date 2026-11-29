import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SOCKET_TOKEN_TTL_SECONDS } from './auth.constants.js';

// What we put inside the access token: the user id and the session (device) id.
export interface AccessPayload {
  sub: string;
  sid: string;
}

// Marks a token that may ONLY open a WebSocket (see AuthController.socketToken).
const SOCKET_USE = 'socket';

// Signs and checks tokens. JwtService comes from JwtModule (configured in AuthModule
// with the secret and the 15 min lifetime).
@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  signAccess(payload: AccessPayload): Promise<string> {
    return this.jwt.signAsync({ sub: payload.sub, sid: payload.sid });
  }

  // A 60-second token for the socket handshake. The `use` claim keeps it from ever
  // working as an access token, and verifyAccess() refuses it.
  signSocket(payload: AccessPayload): Promise<string> {
    return this.jwt.signAsync(
      { sub: payload.sub, sid: payload.sid, use: SOCKET_USE },
      { expiresIn: SOCKET_TOKEN_TTL_SECONDS },
    );
  }

  // Returns null for a missing, expired, or forged token.
  verifyAccess(token: string | undefined): Promise<AccessPayload | null> {
    return this.verify(token, undefined);
  }

  verifySocket(token: unknown): Promise<AccessPayload | null> {
    return this.verify(
      typeof token === 'string' ? token : undefined,
      SOCKET_USE,
    );
  }

  private async verify(
    token: string | undefined,
    use: string | undefined,
  ): Promise<AccessPayload | null> {
    if (!token) return null;
    try {
      const claims = await this.jwt.verifyAsync<
        AccessPayload & { use?: string }
      >(token);
      if (claims.use !== use) return null;
      return claims.sub && claims.sid
        ? { sub: claims.sub, sid: claims.sid }
        : null;
    } catch {
      return null;
    }
  }
}
