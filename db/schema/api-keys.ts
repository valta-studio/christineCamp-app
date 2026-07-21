import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { user } from './auth';
import { tenants } from './tenants';

/**
 * Tenant-scoped API secret keys for external integrations (e.g. the campsite's
 * own website creating reservations). A key is a capability of the same shape
 * as check-in/invite links (`crk_<tenant-id-hex>.<secret>`): the tenant id
 * inside the token lets the public API route enter the correct RLS context
 * (Hard Rule 1), and only the sha256 of the secret is stored — a DB leak never
 * exposes usable keys. Keys are revoked, never deleted, so audit references
 * and usage history survive.
 */
export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    name: text('name').notNull(),
    // sha256 of the key secret; the plaintext is shown once at creation
    secretHash: text('secret_hash').notNull().unique(),
    // first characters of the secret, for recognizing a key in the UI
    keyPrefix: text('key_prefix').notNull(),
    createdByUserId: text('created_by_user_id')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [index('api_keys_tenant_idx').on(t.tenantId), tenantIsolationPolicy('api_keys')],
).enableRLS();
