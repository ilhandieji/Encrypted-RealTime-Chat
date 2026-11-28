import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  it('uses defaults and turns PORT into a number', () => {
    const env = validateEnv({
      DATABASE_URL: 'postgresql://x',
      JWT_ACCESS_SECRET: 'x'.repeat(32),
      PORT: '4100',
    });
    expect(env.PORT).toBe(4100);
    expect(env.CORS_ORIGINS).toBe('http://localhost:3000');
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });
});
