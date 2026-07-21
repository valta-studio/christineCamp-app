// Task 2.5: pre-arrival link tokens (capability parsing + hashing).
import { describe, expect, it } from 'vitest';
import {
  checkinLinkExpiresAt,
  createCheckinToken,
  hashCheckinSecret,
  parseCheckinToken,
} from '@/lib/checkin-token';
import { endOfDayInTz } from '@/lib/time';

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

describe('checkinLinkExpiresAt', () => {
  it('expires at local end of the departure day when known', () => {
    expect(checkinLinkExpiresAt('2026-07-17', '2026-07-20', 'Europe/Vienna')).toEqual(
      endOfDayInTz('2026-07-20', 'Europe/Vienna'),
    );
  });

  it('falls back to the arrival day for open-ended stays', () => {
    expect(checkinLinkExpiresAt('2026-07-17', null, 'Europe/Prague')).toEqual(
      endOfDayInTz('2026-07-17', 'Europe/Prague'),
    );
  });

  it('is DST-safe: end of the spring-forward day is still local 23:59:59.999', () => {
    // 2026-03-29 is the CET→CEST transition (23-hour day) in Europe/Vienna
    const expiry = checkinLinkExpiresAt('2026-03-29', null, 'Europe/Vienna');
    // 23:59:59.999 CEST == 21:59:59.999 UTC
    expect(expiry.toISOString()).toBe('2026-03-29T21:59:59.999Z');
  });
});
