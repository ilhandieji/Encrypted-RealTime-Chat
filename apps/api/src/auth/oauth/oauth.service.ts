import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OAUTH_PROVIDER_IDS,
  OAUTH_PROVIDERS,
  type OAuthProfile,
  type OAuthProvider,
  type OAuthProviderId,
} from './oauth-providers.js';
import { safeReturnTo } from './safe-return-to.js';

// Saved in the short-lived httpOnly OAuth cookie between "start" and "callback".
interface PendingSignIn {
  provider: OAuthProviderId;
  state: string;
  verifier: string;
  returnTo: string;
}

const random = () => randomBytes(32).toString('base64url');
const sameString = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// The OAuth "authorization code" flow, written out by hand so every step is visible:
// 1) start(): send the user to the provider with a random `state` and a PKCE challenge
// 2) finish(): check `state`, trade the one-time `code` (+ PKCE verifier) for a token,
//    then read who the user is.
@Injectable()
export class OAuthService {
  constructor(private readonly config: ConfigService) {}

  private credentials(id: OAuthProviderId) {
    const prefix = id.toUpperCase();
    const clientId = this.config.get<string>(`${prefix}_CLIENT_ID`);
    const clientSecret = this.config.get<string>(`${prefix}_CLIENT_SECRET`);
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }

  // Providers whose keys are set in .env (the login page shows only these).
  enabled(): Array<{ id: OAuthProviderId; name: string }> {
    return OAUTH_PROVIDER_IDS.filter((id) => this.credentials(id)).map(
      (id) => ({ id, name: OAUTH_PROVIDERS[id].name }),
    );
  }

  private provider(id: string) {
    const known = OAUTH_PROVIDER_IDS.find((p) => p === id);
    const credentials = known && this.credentials(known);
    if (!known || !credentials) throw new NotFoundException('Unknown provider');
    return { provider: OAUTH_PROVIDERS[known], ...credentials };
  }

  private callbackUrl(id: OAuthProviderId) {
    const base = this.config.getOrThrow<string>('API_PUBLIC_URL');
    return `${base}/api/v1/auth/${id}/callback`;
  }

  start(id: string, returnTo: unknown) {
    const { provider, clientId } = this.provider(id);
    const pending: PendingSignIn = {
      provider: provider.id,
      state: random(),
      verifier: random(),
      returnTo: safeReturnTo(returnTo),
    };
    // PKCE: we send a hash of `verifier` now and the verifier itself later, so a
    // stolen `code` is useless without it.
    const challenge = createHash('sha256')
      .update(pending.verifier)
      .digest('base64url');
    const url = new URL(provider.authorizeUrl);
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: this.callbackUrl(provider.id),
      response_type: 'code',
      scope: provider.scope,
      state: pending.state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    }).toString();
    return { url: url.toString(), cookie: JSON.stringify(pending) };
  }

  async finish(
    id: string,
    query: { code?: string; state?: string },
    cookie: string | undefined,
  ): Promise<{ profile: OAuthProfile; returnTo: string }> {
    const { provider, clientId, clientSecret } = this.provider(id);
    const pending = parsePending(cookie);
    // `state` proves this callback answers a sign-in that started in THIS browser.
    if (
      !pending ||
      pending.provider !== provider.id ||
      !query.code ||
      !query.state ||
      !sameString(query.state, pending.state)
    ) {
      throw new Error('Invalid OAuth state');
    }
    const accessToken = await this.exchangeCode(provider, {
      clientId,
      clientSecret,
      code: query.code,
      verifier: pending.verifier,
    });
    const profile = await provider.fetchProfile(accessToken);
    return { profile, returnTo: pending.returnTo };
  }

  private async exchangeCode(
    provider: OAuthProvider,
    input: {
      clientId: string;
      clientSecret: string;
      code: string;
      verifier: string;
    },
  ): Promise<string> {
    const response = await fetch(provider.tokenUrl, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: input.clientId,
        client_secret: input.clientSecret,
        code: input.code,
        code_verifier: input.verifier,
        grant_type: 'authorization_code',
        redirect_uri: this.callbackUrl(provider.id),
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
    };
    if (!response.ok || !data.access_token) {
      throw new Error(`Token exchange failed (${response.status})`);
    }
    return data.access_token;
  }
}

function parsePending(cookie: string | undefined): PendingSignIn | null {
  if (!cookie) return null;
  try {
    return JSON.parse(cookie) as PendingSignIn;
  } catch {
    return null;
  }
}
