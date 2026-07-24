/**
 * Pre-arrival self-check-in link tokens (task 2.5). A token is a capability:
 * `<tenant-id-hex>.<secret>`. The tenant id travels inside the token so the
 * unauthenticated guest route can enter the correct RLS context (Hard Rule 1);
 * only the sha256 of the secret is stored on the booking, so a DB leak never
 * exposes usable links.
 */
import { createHash, randomBytes } from 'node:crypto';
import { endOfDayInTz } from '@/lib/time';

const UUID_HEX = /^[0-9a-f]{32}$/;
const SECRET = /^[A-Za-z0-9_-]{20,64}$/;

export type CheckinToken = { token: string; hash: string };
export type ParsedCheckinToken = { tenantId: string; secretHash: string };

export function createCheckinToken(tenantId: string): CheckinToken {
  const secret = randomBytes(24).toString('base64url');
  return {
    token: `${tenantId.replaceAll('-', '')}.${secret}`,
    hash: hashCheckinSecret(secret),
  };
}

export function hashCheckinSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** Link dies at local end of the last stay day (departure if known, else arrival). */
export function checkinLinkExpiresAt(
  arrivalDate: string,
  departureDate: string | null,
  timezone: string,
): Date {
  return endOfDayInTz(departureDate ?? arrivalDate, timezone);
}

/** Parses and normalizes a token from the URL; null for anything malformed. */
export function parseCheckinToken(token: string): ParsedCheckinToken | null {
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const hex = token.slice(0, dot).toLowerCase();
  const secret = token.slice(dot + 1);
  if (!UUID_HEX.test(hex) || !SECRET.test(secret)) return null;
  const tenantId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return { tenantId, secretHash: hashCheckinSecret(secret) };
}
