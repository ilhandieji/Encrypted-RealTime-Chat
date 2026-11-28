// Everything that differs between OAuth providers. Adding a provider = one more entry
// here, its two env variables, and a callback URL in that provider's console.

export const OAUTH_PROVIDER_IDS = ['google', 'github'] as const;
export type OAuthProviderId = (typeof OAUTH_PROVIDER_IDS)[number];

// The identity we need from any provider.
export interface OAuthProfile {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  image?: string;
}

export interface OAuthProvider {
  id: OAuthProviderId;
  name: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  fetchProfile(accessToken: string): Promise<OAuthProfile>;
}

async function getJson<T>(url: string, accessToken: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: 'application/json',
      'user-agent': 'relay-api',
    },
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

const google: OAuthProvider = {
  id: 'google',
  name: 'Google',
  authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  scope: 'openid email profile',
  async fetchProfile(accessToken) {
    const user = await getJson<{
      sub: string;
      email: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    }>('https://openidconnect.googleapis.com/v1/userinfo', accessToken);
    return {
      providerAccountId: user.sub,
      email: user.email,
      emailVerified: user.email_verified === true,
      name: user.name,
      image: user.picture,
    };
  },
};

const github: OAuthProvider = {
  id: 'github',
  name: 'GitHub',
  authorizeUrl: 'https://github.com/login/oauth/authorize',
  tokenUrl: 'https://github.com/login/oauth/access_token',
  scope: 'read:user user:email',
  async fetchProfile(accessToken) {
    const user = await getJson<{
      id: number;
      login: string;
      name: string | null;
      avatar_url: string;
    }>('https://api.github.com/user', accessToken);
    // The profile email may be hidden, so ask for the list and take a verified one.
    const emails = await getJson<
      Array<{ email: string; primary: boolean; verified: boolean }>
    >('https://api.github.com/user/emails', accessToken);
    const email =
      emails.find((e) => e.primary && e.verified) ??
      emails.find((e) => e.verified);
    if (!email) throw new Error('GitHub account has no verified email');
    return {
      providerAccountId: String(user.id),
      email: email.email,
      emailVerified: true,
      name: user.name ?? user.login,
      image: user.avatar_url,
    };
  },
};

export const OAUTH_PROVIDERS: Record<OAuthProviderId, OAuthProvider> = {
  google,
  github,
};
