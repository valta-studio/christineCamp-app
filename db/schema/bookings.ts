import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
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
    // human-readable per-tenant reservation number (e.g. R-00001), allocated
    // server-side from tenants.booking_seq; unique within the tenant
    reservationNumber: text('reservation_number'),
    arrivalDate: date('arrival_date').notNull(),
    departureDate: date('departure_date'),
    // expected party composition at booking time; each count optional —
    // walk-ins and phone bookings may leave them unknown
    adults: integer('adults'),
    children: integer('children'),
    pets: integer('pets'),
    // expected local time of arrival (time-of-day, no timezone); the tenant
    // timezone applies. Optional — captured as an arrival hint for reception
    arrivalTime: time('arrival_time'),
    status: bookingStatusEnum('status').notNull().default('expected'),
    source: text('source').notNull().default('manual'),
    // reservation contact details captured at booking time; all optional —
    // walk-ins and phone bookings may have only some (or none) of these
    guestName: text('guest_name'),
    guestPhone: text('guest_phone'),
    // where the pre-arrival self-check-in link is sent; optional — walk-ins
    // and phone bookings have none
    guestEmail: text('guest_email'),
    // ISO 3166-1 alpha-3; picks the language of guest-facing mail (default en)
    guestNationality: text('guest_nationality'),
    // free-form internal note for reception (pitch preferences, arrival hints);
    // never shown to the guest
    note: text('note'),
    // accommodation selected at booking time; values are the tenant's configured
    // labels (settings.accommodationTypes) — historic strings survive renames
    accommodationTypes: text('accommodation_types').array().notNull().default([]),
    // instant the party physically arrived (starts the AT T+20h alert clock, task 2.4)
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    // sha256 of the pre-arrival self-check-in link secret (task 2.5); the
    // plaintext token is shown once at generation and never stored
    checkinTokenHash: text('checkin_token_hash').unique(),
    // link dies at local end of the last stay day; null = generated before
    // expiry existed (treated as non-expiring)
    checkinTokenExpiresAt: timestamp('checkin_token_expires_at', { withTimezone: true }),
    // telemetry only — the send itself is audited via booking.checkin_link_send
    checkinLinkSentAt: timestamp('checkin_link_sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('bookings_tenant_arrival_idx').on(t.tenantId, t.arrivalDate),
    uniqueIndex('bookings_tenant_reservation_number_idx').on(t.tenantId, t.reservationNumber),
    tenantIsolationPolicy('bookings'),
  ],
).enableRLS();
