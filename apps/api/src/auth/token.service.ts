import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

// What we put inside the access token: the user id and the session (device) id.
export interface AccessPayload {
  sub: string;
  sid: string;
}

// Signs and checks access tokens. JwtService comes from JwtModule (configured in
// AuthModule with the secret and the 15 min lifetime). Later the Socket.IO gateway
// will use verifyAccess() too.
@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  signAccess(payload: AccessPayload): Promise<string> {
    return this.jwt.signAsync({ sub: payload.sub, sid: payload.sid });
  }

  // Returns null for a missing, expired, or forged token.
  async verifyAccess(token: string | undefined): Promise<AccessPayload | null> {
    if (!token) return null;
    try {
      const { sub, sid } = await this.jwt.verifyAsync<AccessPayload>(token);
      return sub && sid ? { sub, sid } : null;
    } catch {
      return null;
    }
  }
}
