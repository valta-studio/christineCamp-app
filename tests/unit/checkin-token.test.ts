// Task 2.5: pre-arrival link tokens (capability parsing + hashing).
import { describe, expect, it } from 'vitest';
import { createCheckinToken, hashCheckinSecret, parseCheckinToken } from '@/lib/checkin-token';

const TENANT = '11111111-1111-4111-8111-2222222222aa';

describe('checkin tokens', () => {
  it('round-trips: parse recovers the tenant and the hash matches the stored one', () => {
    const { token, hash } = createCheckinToken(TENANT);
    const parsed = parseCheckinToken(token);
    expect(parsed).not.toBeNull();
    expect(parsed!.tenantId).toBe(TENANT);
    expect(parsed!.secretHash).toBe(hash);
  });

  it('every token is unique and the plaintext never equals the stored hash', () => {
    const a = createCheckinToken(TENANT);
    const b = createCheckinToken(TENANT);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).not.toBe(b.hash);
    expect(a.token).not.toContain(a.hash);
  });

  it('rejects malformed tokens', () => {
    expect(parseCheckinToken('')).toBeNull();
    expect(parseCheckinToken('no-dot-here')).toBeNull();
    expect(parseCheckinToken('shorthex.secret-part-long-enough')).toBeNull();
    expect(parseCheckinToken(`${'g'.repeat(32)}.secret-part-long-enough`)).toBeNull(); // non-hex
    expect(parseCheckinToken(`${'a'.repeat(32)}.short`)).toBeNull();
    expect(parseCheckinToken(`${'a'.repeat(32)}.bad secret with spaces!!`)).toBeNull();
  });

  it('a tampered secret hashes to a different value', () => {
    const { token, hash } = createCheckinToken(TENANT);
    const [hex, secret] = token.split('.') as [string, string];
    const tampered = parseCheckinToken(`${hex}.${secret.slice(0, -1)}X`);
    expect(tampered!.secretHash).not.toBe(hash);
  });

  it('hashing is deterministic (lookup key)', () => {
    expect(hashCheckinSecret('abc')).toBe(hashCheckinSecret('abc'));
  });
});
