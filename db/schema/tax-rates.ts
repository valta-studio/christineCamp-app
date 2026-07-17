import { date, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { tenants } from './tenants';

/**
 * Effective-dated tourist-tax rates (task 2.6). One row per rate period of the
 * tenant's Gemeinde/obec; the engine picks the period covering each night.
 * Amounts are per taxable person-night in the tenant currency's minor unit
 * (cents/haléře).
 */
export const taxRates = pgTable(
  'tax_rates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    /** First night the rate applies to (inclusive). */
    validFrom: date('valid_from').notNull(),
    /** Last night the rate applies to (inclusive); null = until superseded. */
    validTo: date('valid_to'),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    /** Persons younger than this on a given night are exempt (e.g. 15 AT, 18 CZ); null = no age exemption. */
    exemptUnderAge: integer('exempt_under_age'),
    label: text('label'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('tax_rates_tenant_valid_idx').on(t.tenantId, t.validFrom),
    tenantIsolationPolicy('tax_rates'),
  ],
).enableRLS();
