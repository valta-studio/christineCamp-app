import {
  boolean,
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { bookings } from './bookings';
import { tenants } from './tenants';

// The six AT Meldegesetz gender options.
export const atGenderEnum = pgEnum('at_gender', [
  'maennlich',
  'weiblich',
  'divers',
  'inter',
  'offen',
  'keine_angabe',
]);

// Extracted document fields + raw MRZ text only — never document images
// (Hard Rule 2). The only stored image is the AT signature, referenced by
// signature_object_key in object storage.
export const guests = pgTable(
  'guests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    bookingId: uuid('booking_id').references(() => bookings.id),

    // document (from MRZ or manual entry)
    mrzRaw: text('mrz_raw'),
    documentType: text('document_type').notNull(),
    documentNumber: text('document_number').notNull(),
    issuingState: text('issuing_state'),
    nationality: text('nationality').notNull(),

    lastName: text('last_name').notNull(),
    firstName: text('first_name').notNull(),
    birthDate: date('birth_date').notNull(),
    gender: atGenderEnum('gender'),

    addressStreet: text('address_street'),
    addressCity: text('address_city'),
    addressPostalCode: text('address_postal_code'),
    addressCountry: text('address_country'),

    arrivalDate: date('arrival_date').notNull(),
    departureDate: date('departure_date'),
    actualDepartureDate: date('actual_departure_date'),

    // CZ-specific
    visaNumber: text('visa_number'),
    purposeCode: text('purpose_code'),

    // AT-specific
    signatureObjectKey: text('signature_object_key'),
    meldezettelRequired: boolean('meldezettel_required').notNull().default(false),

    // when the guest arrived / the record was created (starts the AT 24h clock)
    arrivalAt: timestamp('arrival_at', { withTimezone: true }).notNull().defaultNow(),
    // when the statutory register entry was completed
    registeredAt: timestamp('registered_at', { withTimezone: true }),
    checkedOutAt: timestamp('checked_out_at', { withTimezone: true }),

    // Hard Rule 3: checksum failures need explicit human confirmation
    confirmedDespiteChecksum: boolean('confirmed_despite_checksum').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('guests_tenant_arrival_idx').on(t.tenantId, t.arrivalDate),
    index('guests_tenant_registered_idx').on(t.tenantId, t.registeredAt),
    tenantIsolationPolicy('guests'),
  ],
).enableRLS();

export const coTravelers = pgTable(
  'co_travelers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    guestId: uuid('guest_id')
      .notNull()
      .references(() => guests.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    birthDate: date('birth_date').notNull(),
  },
  (t) => [
    index('co_travelers_guest_idx').on(t.guestId),
    tenantIsolationPolicy('co_travelers'),
  ],
).enableRLS();
