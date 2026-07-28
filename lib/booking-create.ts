import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { bookings, tenants } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';
import type { MutationOutcome } from './mutate';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// HH:MM or HH:MM:SS (24h) — native <input type="time"> emits HH:MM
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

const bookingFields = {
  // optional: when blank, the auto-generated reservation number is used as the label
  label: z.string().trim().min(1).max(200).nullable(),
  arrivalDate: z.string().regex(ISO_DATE),
  departureDate: z.string().regex(ISO_DATE).nullable(),
  // expected party composition; at least one adult when the count is known
  adults: z.number().int().min(1).max(999).nullable(),
  children: z.number().int().min(0).max(999).nullable(),
  pets: z.number().int().min(0).max(99).nullable(),
  // expected local time of arrival (HH:MM)
  arrivalTime: z.string().regex(TIME_OF_DAY).nullable(),
  guestName: z.string().trim().min(1).max(200).nullable(),
  guestPhone: z.string().trim().min(1).max(50).nullable(),
  guestEmail: z.string().trim().email().nullable(),
  // ISO 3166-1 alpha-3; guest-facing mail is sent in this nationality's
  // language (de/cs) and falls back to English when unknown
  guestNationality: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .transform((v) => v.toUpperCase())
    .nullable(),
  note: z.string().trim().min(1).max(2000).nullable(),
  // free strings, not validated against the tenant's configured list — a
  // booking whose type was since removed from settings must stay editable
  accommodationTypes: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
};

const departureNotBeforeArrival = {
  message: 'departure must not be before arrival',
  path: ['departureDate'],
};

export const CreateBookingSchema = z
  .object(bookingFields)
  .refine((b) => b.departureDate === null || b.departureDate >= b.arrivalDate, departureNotBeforeArrival);

/** Public-API variant: external clients omit fields rather than send null. */
export const ApiCreateBookingSchema = z
  .object({
    ...bookingFields,
    label: bookingFields.label.nullish().transform((v) => v ?? null),
    departureDate: bookingFields.departureDate.nullish().transform((v) => v ?? null),
    adults: bookingFields.adults.nullish().transform((v) => v ?? null),
    children: bookingFields.children.nullish().transform((v) => v ?? null),
    pets: bookingFields.pets.nullish().transform((v) => v ?? null),
    arrivalTime: bookingFields.arrivalTime.nullish().transform((v) => v ?? null),
    guestName: bookingFields.guestName.nullish().transform((v) => v ?? null),
    guestPhone: bookingFields.guestPhone.nullish().transform((v) => v ?? null),
    guestEmail: bookingFields.guestEmail.nullish().transform((v) => v ?? null),
    guestNationality: bookingFields.guestNationality.nullish().transform((v) => v ?? null),
    note: bookingFields.note.nullish().transform((v) => v ?? null),
    accommodationTypes: z
      .array(z.string().trim().min(1).max(100))
      .max(50)
      .nullish()
      .transform((v) => v ?? []),
  })
  .refine((b) => b.departureDate === null || b.departureDate >= b.arrivalDate, departureNotBeforeArrival);

export type CreateBookingInput = z.output<typeof CreateBookingSchema>;

/**
 * Booking creation shared by the dashboard Server Action and the public API
 * route, so reservation numbering and audit shape can never drift apart.
 */
export async function createBookingWork(
  tx: TenantTx,
  input: CreateBookingInput,
  tenantId: string,
  source: 'manual' | 'api',
): Promise<MutationOutcome<{ id: string; reservationNumber: string }>> {
  // Allocate the next per-tenant reservation number. The UPDATE ... RETURNING
  // takes a row lock on the tenant, serializing concurrent creates so numbers
  // never collide or skip; a rollback reverts the bump too (no gaps).
  const [seqRow] = await tx
    .update(tenants)
    .set({ bookingSeq: sql`${tenants.bookingSeq} + 1` })
    .where(eq(tenants.id, tenantId))
    .returning({ seq: tenants.bookingSeq });
  if (!seqRow) throw new Error('tenant not found for reservation number');
  const reservationNumber = `R-${String(seqRow.seq).padStart(5, '0')}`;
  const label = input.label ?? reservationNumber;

  const [row] = await tx
    .insert(bookings)
    .values({
      tenantId,
      reservationNumber,
      label,
      arrivalDate: input.arrivalDate,
      departureDate: input.departureDate,
      adults: input.adults,
      children: input.children,
      pets: input.pets,
      arrivalTime: input.arrivalTime,
      guestName: input.guestName,
      guestPhone: input.guestPhone,
      guestEmail: input.guestEmail,
      guestNationality: input.guestNationality,
      note: input.note,
      accommodationTypes: input.accommodationTypes,
      source,
    })
    .returning({ id: bookings.id });
  if (!row) throw new Error('booking insert returned no row');
  return {
    result: { id: row.id, reservationNumber },
    entityId: row.id,
    after: { ...input, reservationNumber, label, source },
  };
}
