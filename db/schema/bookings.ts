import { date, index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { tenants } from './tenants';

export const bookingStatusEnum = pgEnum('booking_status', ['expected', 'arrived', 'cancelled']);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    label: text('label').notNull(),
    arrivalDate: date('arrival_date').notNull(),
    departureDate: date('departure_date'),
    status: bookingStatusEnum('status').notNull().default('expected'),
    source: text('source').notNull().default('manual'),
    // instant the party physically arrived (starts the AT T+20h alert clock, task 2.4)
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    // sha256 of the pre-arrival self-check-in link secret (task 2.5); the
    // plaintext token is shown once at generation and never stored
    checkinTokenHash: text('checkin_token_hash').unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('bookings_tenant_arrival_idx').on(t.tenantId, t.arrivalDate),
    tenantIsolationPolicy('bookings'),
  ],
).enableRLS();
