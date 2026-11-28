import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('accepts the right password and rejects a wrong one', async () => {
    const stored = await hashPassword('correct horse');
    expect(await verifyPassword('correct horse', stored)).toBe(true);
    expect(await verifyPassword('wrong horse', stored)).toBe(false);
  });

  it('never stores the plain password and salts every hash', async () => {
    const a = await hashPassword('same');
    const b = await hashPassword('same');
    expect(a).not.toContain('same');
    expect(a).not.toBe(b);
  });

  it('rejects a malformed stored value', async () => {
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
  });
});
