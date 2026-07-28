import { sql } from 'drizzle-orm';
import { integer, jsonb, pgEnum, pgPolicy, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { appRole, tenantGuc } from '../rls';

export const countryEnum = pgEnum('country', ['AT', 'CZ']);

// Billing/ownership umbrella. Only INSERT is open to the app role (tenant
// self-registration writes the umbrella org); SELECT/UPDATE/DELETE have no
// policies, so orgs stay invisible to the app after creation.
export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    pgPolicy('organizations_insert_signup', {
      for: 'insert',
      to: appRole,
      withCheck: sql`true`,
    }),
  ],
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
  // shared: accommodation types offered as checkboxes on bookings
  // (labels-as-values; historic bookings keep their stored strings)
  accommodationTypes?: string[];
  // shared: compliance alert email preferences (jobs/processors/deadline-alerts.ts);
  // undefined booleans mean enabled — alerts are statutory-compliance aids, default ON
  notifications?: {
    atMissingRegister?: boolean;
    czEscalation?: boolean;
    extraRecipients?: string[];
  };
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
    // monotonic counter backing human-readable per-tenant reservation numbers;
    // bumped inside the booking-create transaction (the row lock serializes
    // concurrent allocations, so numbers never collide or skip)
    bookingSeq: integer('booking_seq').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    // Slug lookup must work before tenant context exists; the row holds no guest data.
    pgPolicy('tenants_select_all', {
      for: 'select',
      to: appRole,
      using: sql`true`,
    }),
    // Tenant self-registration bootstrap: the signup action generates the new
    // tenant id, opens withTenant(newId) and may then create exactly that
    // tenant — inserting any other tenant id stays denied.
    pgPolicy('tenants_insert_self', {
      for: 'insert',
      to: appRole,
      withCheck: sql`id = ${tenantGuc}`,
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
