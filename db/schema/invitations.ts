import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { user } from './auth';
import { roleEnum } from './memberships';
import { tenants } from './tenants';

/**
 * Pending invitations to join a tenant's team. The invite link is a capability
 * (`<tenant-id-hex>.<secret>`, same shape as pre-arrival check-in links): the
 * tenant id inside the token lets the accept route enter the correct RLS
 * context, and only the sha256 of the secret is stored — a DB leak never
 * exposes usable invite links.
 */
export const tenantInvitations = pgTable(
  'tenant_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: roleEnum('role').notNull(),
    // sha256 of the invite link secret; the plaintext travels only in the email
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => user.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('tenant_invitations_tenant_email_idx').on(t.tenantId, t.email),
    tenantIsolationPolicy('tenant_invitations'),
  ],
).enableRLS();
