/**
 * Team invite link tokens. Same capability shape as pre-arrival check-in links
 * (`lib/checkin-token.ts`): `<tenant-id-hex>.<secret>`. The tenant id travels
 * inside the token so the unauthenticated accept route can enter the correct
 * RLS context (Hard Rule 1); only the sha256 of the secret is stored on the
 * invitation, so a DB leak never exposes usable invite links.
 */
import { createHash, randomBytes } from 'node:crypto';
import { addHoursInstant } from '@/lib/time';

const UUID_HEX = /^[0-9a-f]{32}$/;
const SECRET = /^[A-Za-z0-9_-]{20,64}$/;

/** Invites are short-lived: the link dies 7 days after it was created. */
export const INVITE_TTL_HOURS = 7 * 24;

export type InviteToken = { token: string; hash: string };
export type ParsedInviteToken = { tenantId: string; secretHash: string };

export function createInviteToken(tenantId: string): InviteToken {
  const secret = randomBytes(24).toString('base64url');
  return {
    token: `${tenantId.replaceAll('-', '')}.${secret}`,
    hash: hashInviteSecret(secret),
  };
}

export function hashInviteSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export function inviteExpiresAt(now: Date): Date {
  return addHoursInstant(now, INVITE_TTL_HOURS);
}

/** Parses and normalizes a token from the URL; null for anything malformed. */
export function parseInviteToken(token: string): ParsedInviteToken | null {
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const hex = token.slice(0, dot).toLowerCase();
  const secret = token.slice(dot + 1);
  if (!UUID_HEX.test(hex) || !SECRET.test(secret)) return null;
  const tenantId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return { tenantId, secretHash: hashInviteSecret(secret) };
}
