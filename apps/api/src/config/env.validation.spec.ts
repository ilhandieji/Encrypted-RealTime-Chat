import { NodeEnv, validateEnv } from './env.validation.js';

const VALID = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db' };

describe('validateEnv', () => {
  it('applies defaults and converts PORT to a number', () => {
    const env = validateEnv({ ...VALID, PORT: '4100' });
    expect(env.PORT).toBe(4100);
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
    expect(env.CORS_ORIGINS).toBe('http://localhost:3000');
  });

  it('rejects a missing DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects a non-redis REDIS_URL', () => {
    expect(() => validateEnv({ ...VALID, REDIS_URL: 'http://x' })).toThrow(
      /REDIS_URL/,
    );
  });
});
