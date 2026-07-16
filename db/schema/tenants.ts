import { sql } from 'drizzle-orm';
import { jsonb, pgEnum, pgPolicy, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { appRole, tenantGuc } from '../rls';

export const countryEnum = pgEnum('country', ['AT', 'CZ']);

// Billing/ownership umbrella. No app-role policies at all: only the migrator
// (owner) touches it for now, so RLS-enabled-without-policy = deny everything.
export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [],
).enableRLS();

/** Tenant settings persisted as jsonb; country-specific, validated by Zod in the settings form. */
export type TenantSettings = {
  // AT
  gemeinde?: string;
  meldebehoerde?: string;
  // CZ
  idub?: string;
  zkratka?: string;
  okres?: string;
};

export const tenants = pgTable(
  'tenants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    country: countryEnum('country').notNull(),
    timezone: text('timezone').notNull(),
    settings: jsonb('settings').$type<TenantSettings>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    // Slug lookup must work before tenant context exists; the row holds no guest data.
    pgPolicy('tenants_select_all', {
      for: 'select',
      to: appRole,
      using: sql`true`,
    }),
    // Settings updates (task 1.9) only within the active tenant context.
    pgPolicy('tenants_update_self', {
      for: 'update',
      to: appRole,
      using: sql`id = ${tenantGuc}`,
      withCheck: sql`id = ${tenantGuc}`,
    }),
  ],
).enableRLS();
