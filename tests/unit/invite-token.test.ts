// Team invite link tokens (capability parsing + hashing + TTL).
import { describe, expect, it } from 'vitest';
import {
  createInviteToken,
  hashInviteSecret,
  INVITE_TTL_HOURS,
  inviteExpiresAt,
  parseInviteToken,
} from '@/lib/invite-token';
import { MS_PER_HOUR } from '@/lib/time';

const TENANT = '11111111-1111-4111-8111-2222222222aa';

describe('invite tokens', () => {
  it('round-trips: parse recovers the tenant and the hash matches the stored one', () => {
    const { token, hash } = createInviteToken(TENANT);
    const parsed = parseInviteToken(token);
    expect(parsed).not.toBeNull();
    expect(parsed!.tenantId).toBe(TENANT);
    expect(parsed!.secretHash).toBe(hash);
  });

  it('every token is unique and the plaintext never equals the stored hash', () => {
    const a = createInviteToken(TENANT);
    const b = createInviteToken(TENANT);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).not.toBe(b.hash);
    expect(a.token).not.toContain(a.hash);
  });

  it('rejects malformed tokens', () => {
    expect(parseInviteToken('')).toBeNull();
    expect(parseInviteToken('no-dot-here')).toBeNull();
    expect(parseInviteToken('shorthex.secret-part-long-enough')).toBeNull();
    expect(parseInviteToken(`${'g'.repeat(32)}.secret-part-long-enough`)).toBeNull(); // non-hex
    expect(parseInviteToken(`${'a'.repeat(32)}.short`)).toBeNull();
    expect(parseInviteToken(`${'a'.repeat(32)}.bad secret with spaces!!`)).toBeNull();
  });

  it('a tampered secret hashes to a different value', () => {
    const { token, hash } = createInviteToken(TENANT);
    const [hex, secret] = token.split('.') as [string, string];
    const tampered = parseInviteToken(`${hex}.${secret.slice(0, -1)}X`);
    expect(tampered!.secretHash).not.toBe(hash);
  });

  it('hashing is deterministic (lookup key)', () => {
    expect(hashInviteSecret('abc')).toBe(hashInviteSecret('abc'));
  });

  it('expires exactly 7 days after creation', () => {
    const now = new Date('2026-07-17T10:00:00Z');
    expect(inviteExpiresAt(now).getTime()).toBe(now.getTime() + INVITE_TTL_HOURS * MS_PER_HOUR);
    expect(INVITE_TTL_HOURS).toBe(168);
  });
});
