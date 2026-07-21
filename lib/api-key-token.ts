/**
 * API secret keys for external integrations (e.g. a campsite website creating
 * reservations). A key is a capability: `crk_<tenant-id-hex>.<secret>` — same
 * shape as check-in/invite links. The tenant id travels inside the token so the
 * unauthenticated API route can enter the correct RLS context (Hard Rule 1);
 * only the sha256 of the secret is stored, so a DB leak never exposes usable
 * keys. The `crk_` prefix makes leaked keys findable by secret scanners.
 */
import { createHash, randomBytes } from 'node:crypto';

const TOKEN_PREFIX = 'crk_';
const UUID_HEX = /^[0-9a-f]{32}$/;
const SECRET = /^[A-Za-z0-9_-]{20,64}$/;
const KEY_PREFIX_LENGTH = 8;

export type ApiKeyToken = { token: string; hash: string; keyPrefix: string };
export type ParsedApiKeyToken = { tenantId: string; secretHash: string };

export function createApiKeyToken(tenantId: string): ApiKeyToken {
  const secret = randomBytes(24).toString('base64url');
  return {
    token: `${TOKEN_PREFIX}${tenantId.replaceAll('-', '')}.${secret}`,
    hash: hashApiKeySecret(secret),
    keyPrefix: secret.slice(0, KEY_PREFIX_LENGTH),
  };
}

export function hashApiKeySecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** Parses and normalizes a bearer token; null for anything malformed. */
export function parseApiKeyToken(token: string): ParsedApiKeyToken | null {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const rest = token.slice(TOKEN_PREFIX.length);
  const dot = rest.indexOf('.');
  if (dot < 0) return null;
  const hex = rest.slice(0, dot).toLowerCase();
  const secret = rest.slice(dot + 1);
  if (!UUID_HEX.test(hex) || !SECRET.test(secret)) return null;
  const tenantId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return { tenantId, secretHash: hashApiKeySecret(secret) };
}
