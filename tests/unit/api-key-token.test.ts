// API secret keys for external integrations (capability parsing + hashing).
import { describe, expect, it } from 'vitest';
import { createApiKeyToken, hashApiKeySecret, parseApiKeyToken } from '@/lib/api-key-token';

const TENANT = '11111111-1111-4111-8111-2222222222aa';

describe('api key tokens', () => {
  it('round-trips: parse recovers the tenant and the hash matches the stored one', () => {
    const { token, hash } = createApiKeyToken(TENANT);
    const parsed = parseApiKeyToken(token);
    expect(parsed).not.toBeNull();
    expect(parsed!.tenantId).toBe(TENANT);
    expect(parsed!.secretHash).toBe(hash);
  });

  it('tokens carry the crk_ prefix and a display prefix of the secret', () => {
    const { token, keyPrefix } = createApiKeyToken(TENANT);
    expect(token.startsWith('crk_')).toBe(true);
    expect(keyPrefix).toHaveLength(8);
    expect(token).toContain(`.${keyPrefix}`);
  });

  it('every token is unique and the plaintext never equals the stored hash', () => {
    const a = createApiKeyToken(TENANT);
    const b = createApiKeyToken(TENANT);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).not.toBe(b.hash);
    expect(a.token).not.toContain(a.hash);
  });

  it('rejects malformed tokens', () => {
    const hex = TENANT.replaceAll('-', '');
    expect(parseApiKeyToken('')).toBeNull();
    expect(parseApiKeyToken(`${hex}.secret-part-long-enough`)).toBeNull(); // missing crk_
    expect(parseApiKeyToken('crk_no-dot-here')).toBeNull();
    expect(parseApiKeyToken('crk_shorthex.secret-part-long-enough')).toBeNull();
    expect(parseApiKeyToken(`crk_${'g'.repeat(32)}.secret-part-long-enough`)).toBeNull(); // non-hex
    expect(parseApiKeyToken(`crk_${hex}.short`)).toBeNull();
    expect(parseApiKeyToken(`crk_${hex}.bad secret with spaces!!`)).toBeNull();
  });

  it('a tampered secret hashes to a different value', () => {
    const { token, hash } = createApiKeyToken(TENANT);
    const [head, secret] = token.split('.') as [string, string];
    // flip to a char that differs from the original — 'X' alone is a no-op
    // whenever the random secret already ends in 'X'
    const flip = secret.endsWith('X') ? 'Y' : 'X';
    const tampered = parseApiKeyToken(`${head}.${secret.slice(0, -1)}${flip}`);
    expect(tampered!.secretHash).not.toBe(hash);
  });

  it('hashing is deterministic (lookup key)', () => {
    expect(hashApiKeySecret('abc')).toBe(hashApiKeySecret('abc'));
  });
});
