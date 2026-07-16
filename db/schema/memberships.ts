import { sql } from 'drizzle-orm';
import { pgEnum, pgPolicy, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { appRole, tenantGuc, userGuc } from '../rls';
import { user } from './auth';
import { tenants } from './tenants';

export const roleEnum = pgEnum('membership_role', ['owner', 'manager', 'reception', 'readonly']);

export const tenantMemberships = pgTable(
  'tenant_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: roleEnum('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('tenant_memberships_tenant_user').on(t.tenantId, t.userId),
    // Readable either inside the tenant context OR as the session user resolving
    // their own memberships (the bootstrap lookup before tenant context exists).
    pgPolicy('tenant_memberships_select', {
      for: 'select',
      to: appRole,
      using: sql`tenant_id = ${tenantGuc} or user_id = ${userGuc}`,
    }),
    // Membership administration stays within the tenant context.
    pgPolicy('tenant_memberships_insert', {
      for: 'insert',
      to: appRole,
      withCheck: sql`tenant_id = ${tenantGuc}`,
    }),
    pgPolicy('tenant_memberships_update', {
      for: 'update',
      to: appRole,
      using: sql`tenant_id = ${tenantGuc}`,
      withCheck: sql`tenant_id = ${tenantGuc}`,
    }),
    pgPolicy('tenant_memberships_delete', {
      for: 'delete',
      to: appRole,
      using: sql`tenant_id = ${tenantGuc}`,
    }),
  ],
).enableRLS();
