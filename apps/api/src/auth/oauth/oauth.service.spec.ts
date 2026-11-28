import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { OAuthService } from './oauth.service.js';
import { safeReturnTo } from './safe-return-to.js';

const service = (env: Record<string, string>) =>
  new OAuthService(
    new ConfigService({ API_PUBLIC_URL: 'http://localhost:4000', ...env }),
  );

const google = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' };

describe('OAuthService', () => {
  it('lists only providers with keys', () => {
    expect(service({}).enabled()).toEqual([]);
    expect(service(google).enabled()).toEqual([
      { id: 'google', name: 'Google' },
    ]);
  });

  it('start sends state and a PKCE challenge that matches the saved verifier', () => {
    const { url, cookie } = service(google).start('google', '/contacts');
    const params = new URL(url).searchParams;
    const pending = JSON.parse(cookie);
    expect(params.get('state')).toBe(pending.state);
    expect(params.get('code_challenge')).toBe(
      createHash('sha256').update(pending.verifier).digest('base64url'),
    );
    expect(params.get('redirect_uri')).toBe(
      'http://localhost:4000/api/v1/auth/google/callback',
    );
    expect(pending.returnTo).toBe('/contacts');
  });

  it('finish rejects a wrong state before calling the provider', async () => {
    const oauth = service(google);
    const { cookie } = oauth.start('google', '/');
    await expect(
      oauth.finish('google', { code: 'c', state: 'forged' }, cookie),
    ).rejects.toThrow(/state/);
  });

  it('unknown or unconfigured providers are 404', () => {
    expect(() => service({}).start('google', '/')).toThrow(/Unknown provider/);
    expect(() => service(google).start('evil', '/')).toThrow(
      /Unknown provider/,
    );
  });
});

describe('safeReturnTo', () => {
  it('keeps internal paths and blocks open redirects', () => {
    expect(safeReturnTo('/chats/1?x=2')).toBe('/chats/1?x=2');
    expect(safeReturnTo('//evil.com')).toBe('/chats');
    expect(safeReturnTo('https://evil.com')).toBe('/chats');
    expect(safeReturnTo('/\\evil.com')).toBe('/chats');
    expect(safeReturnTo(undefined)).toBe('/chats');
  });
});
