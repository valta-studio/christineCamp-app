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
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('bookings_tenant_arrival_idx').on(t.tenantId, t.arrivalDate),
    tenantIsolationPolicy('bookings'),
  ],
).enableRLS();
