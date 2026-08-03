'use server';

import { asc, eq, inArray, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { bookings, coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { localeForNationality } from '@/i18n/config';
import { getTenantContext } from '@/lib/auth/context';
import { CreateBookingSchema, createBookingWork } from '@/lib/booking-create';
import { checkinLinkExpiresAt, createCheckinToken } from '@/lib/checkin-token';
import { sendMail } from '@/lib/mail';
import { mutate } from '@/lib/mutate';
import { appBaseUrl, precheckinLinkEmail } from '@/lib/precheckin-email';
import { query } from '@/lib/query';
import { err, ok } from '@/lib/result';
import { deleteSignature } from '@/lib/storage/s3';
import type { BookingDetails } from './booking-details';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

// Bookings render on both the list and the reservation calendar.
function revalidateBookingViews(tenantSlug: string) {
  revalidatePath(`/${tenantSlug}/bookings`);
  revalidatePath(`/${tenantSlug}/calendar`);
}

export async function createBooking(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: CreateBookingSchema,
      action: 'booking.create',
      entity: 'booking',
      work: (tx, input, ctx) => createBookingWork(tx, input, ctx.tenantId, 'manual'),
    },
    rawInput,
  );

  if (result.ok) revalidateBookingViews(tenantSlug);
  return result;
}

const UpdateBookingSchema = z
  .object({
    bookingId: z.string().uuid(),
    // optional: when blank, the label falls back to the reservation number
    label: z.string().trim().min(1).max(200).nullable(),
    arrivalDate: z.string().regex(ISO_DATE),
    departureDate: z.string().regex(ISO_DATE).nullable(),
    adults: z.number().int().min(1).max(999).nullable(),
    children: z.number().int().min(0).max(999).nullable(),
    pets: z.number().int().min(0).max(99).nullable(),
    arrivalTime: z.string().regex(TIME_OF_DAY).nullable(),
    guestName: z.string().trim().min(1).max(200).nullable(),
    guestPhone: z.string().trim().min(1).max(50).nullable(),
    guestEmail: z.string().trim().email().nullable(),
    guestNationality: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/)
      .transform((v) => v.toUpperCase())
      .nullable(),
    note: z.string().trim().min(1).max(2000).nullable(),
    accommodationTypes: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  })
  .refine((b) => b.departureDate === null || b.departureDate >= b.arrivalDate, {
    message: 'departure must not be before arrival',
    path: ['departureDate'],
  });

export async function updateBooking(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: UpdateBookingSchema,
      action: 'booking.update',
      entity: 'booking',
      work: async (tx, input, ctx) => {
        const [before] = await tx
          .select({
            label: bookings.label,
            reservationNumber: bookings.reservationNumber,
            arrivalDate: bookings.arrivalDate,
            departureDate: bookings.departureDate,
            adults: bookings.adults,
            children: bookings.children,
            pets: bookings.pets,
            arrivalTime: bookings.arrivalTime,
            guestName: bookings.guestName,
            guestPhone: bookings.guestPhone,
            guestEmail: bookings.guestEmail,
            guestNationality: bookings.guestNationality,
            note: bookings.note,
            accommodationTypes: bookings.accommodationTypes,
            status: bookings.status,
            hasToken: bookings.checkinTokenHash,
          })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!before) throw new Error('booking not found in tenant');
        if (before.status === 'cancelled') throw new Error('booking is cancelled');

        const label = input.label ?? before.reservationNumber ?? before.label;
        const datesChanged =
          input.arrivalDate !== before.arrivalDate ||
          input.departureDate !== before.departureDate;

        await tx
          .update(bookings)
          .set({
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
            // an active self-check-in link's expiry follows the stay dates
            ...(datesChanged && before.hasToken !== null
              ? {
                  checkinTokenExpiresAt: checkinLinkExpiresAt(
                    input.arrivalDate,
                    input.departureDate,
                    ctx.timezone,
                  ),
                }
              : {}),
          })
          .where(eq(bookings.id, input.bookingId));

        return {
          result: input.bookingId,
          entityId: input.bookingId,
          before: {
            label: before.label,
            arrivalDate: before.arrivalDate,
            departureDate: before.departureDate,
            adults: before.adults,
            children: before.children,
            pets: before.pets,
            arrivalTime: before.arrivalTime,
            guestName: before.guestName,
            guestPhone: before.guestPhone,
            guestEmail: before.guestEmail,
            guestNationality: before.guestNationality,
            note: before.note,
            accommodationTypes: before.accommodationTypes,
          },
          after: {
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
          },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidateBookingViews(tenantSlug);
  return result;
}

const BookingIdSchema = z.object({ bookingId: z.string().uuid() });

/**
 * Generates (or rotates) the pre-arrival self-check-in link. The plaintext
 * token is returned ONCE and never stored — only its hash lands in the DB.
 */
export async function generateCheckinLink(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: BookingIdSchema,
      action: 'booking.checkin_link_generate',
      entity: 'booking',
      work: async (tx, input, ctx) => {
        const [booking] = await tx
          .select({
            id: bookings.id,
            hadToken: bookings.checkinTokenHash,
            status: bookings.status,
            arrivalDate: bookings.arrivalDate,
            departureDate: bookings.departureDate,
          })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!booking) throw new Error('booking not found in tenant');
        if (booking.status === 'cancelled') throw new Error('booking is cancelled');

        const { token, hash } = createCheckinToken(ctx.tenantId);
        await tx
          .update(bookings)
          .set({
            checkinTokenHash: hash,
            checkinTokenExpiresAt: checkinLinkExpiresAt(
              booking.arrivalDate,
              booking.departureDate,
              ctx.timezone,
            ),
          })
          .where(eq(bookings.id, input.bookingId));

        return {
          result: `/c/${token}`,
          entityId: input.bookingId,
          before: { checkinLink: booking.hadToken !== null },
          after: { checkinLink: true, rotated: booking.hadToken !== null },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidateBookingViews(tenantSlug);
  return result;
}

export async function revokeCheckinLink(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: BookingIdSchema,
      action: 'booking.checkin_link_revoke',
      entity: 'booking',
      work: async (tx, input) => {
        const [booking] = await tx
          .select({ id: bookings.id })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!booking) throw new Error('booking not found in tenant');
        await tx
          .update(bookings)
          .set({ checkinTokenHash: null, checkinTokenExpiresAt: null })
          .where(eq(bookings.id, input.bookingId));
        return {
          result: input.bookingId,
          entityId: input.bookingId,
          before: { checkinLink: true },
          after: { checkinLink: false },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidateBookingViews(tenantSlug);
  return result;
}

export async function cancelBooking(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: BookingIdSchema,
      action: 'booking.cancel',
      entity: 'booking',
      work: async (tx, input) => {
        const [booking] = await tx
          .select({ status: bookings.status, hadToken: bookings.checkinTokenHash })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!booking) throw new Error('booking not found in tenant');
        if (booking.status === 'cancelled') throw new Error('booking already cancelled');
        // the self-check-in link dies with the booking; sent_at stays as history
        await tx
          .update(bookings)
          .set({ status: 'cancelled', checkinTokenHash: null, checkinTokenExpiresAt: null })
          .where(eq(bookings.id, input.bookingId));
        return {
          result: input.bookingId,
          entityId: input.bookingId,
          before: { status: booking.status, checkinLink: booking.hadToken !== null },
          after: { status: 'cancelled', checkinLink: false },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidateBookingViews(tenantSlug);
  return result;
}

const RemovePendingGuestSchema = z.object({ guestId: z.string().uuid() });

/**
 * A self-checked-in party member who ends up not travelling: removes the
 * pending entry so the booking stops waiting for a confirmation that will
 * never happen. Only unregistered rows (registered_at IS NULL) can be removed
 * — once registered_at is set the row is a statutory register entry and only
 * ever leaves via retention deletion (task 2.7).
 */
export async function removePendingGuest(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: RemovePendingGuestSchema,
      action: 'guest.self_checkin_remove',
      entity: 'guest',
      work: async (tx, input) => {
        const [guest] = await tx
          .select({
            registeredAt: guests.registeredAt,
            bookingId: guests.bookingId,
            documentNumber: guests.documentNumber,
            nationality: guests.nationality,
            lastName: guests.lastName,
            firstName: guests.firstName,
            signatureObjectKey: guests.signatureObjectKey,
          })
          .from(guests)
          .where(eq(guests.id, input.guestId));
        if (!guest) throw new Error('guest not found in tenant');
        if (guest.registeredAt) throw new Error('guest is already registered');

        const travelers = await tx
          .select({ guestId: coTravelers.guestId })
          .from(coTravelers)
          .where(eq(coTravelers.guestId, input.guestId));
        await tx.delete(coTravelers).where(eq(coTravelers.guestId, input.guestId));
        await tx.delete(guests).where(eq(guests.id, input.guestId));

        return {
          // the key is only handed to the S3 cleanup below — never the client
          result: guest.signatureObjectKey,
          entityId: input.guestId,
          before: {
            bookingId: guest.bookingId,
            documentNumber: guest.documentNumber,
            nationality: guest.nationality,
            lastName: guest.lastName,
            firstName: guest.firstName,
            coTravelers: travelers.length,
            signature: guest.signatureObjectKey !== null,
          },
        };
      },
    },
    rawInput,
  );
  if (!result.ok) return result;

  // The stored signature dies with the pending entry — outside the transaction
  // (no pooled tx across S3 I/O) and best-effort: the row is already gone, so
  // a failed object delete must not surface as a failed removal.
  if (result.value) {
    await deleteSignature(result.value).catch(() => undefined);
  }

  revalidateBookingViews(tenantSlug);
  revalidatePath(`/${tenantSlug}/arrivals`);
  return ok(true as const);
}

/**
 * Rotates the link and emails it to the booking's guest. The SMTP call stays
 * outside the transaction (same rule as S3 in the reception check-in): on a
 * failed send the rotated link remains valid for copy/paste, but
 * checkin_link_sent_at stays null so the UI keeps showing "not sent".
 */
export async function sendCheckinLink(tenantSlug: string, rawInput: unknown) {
  const rotated = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: BookingIdSchema,
      action: 'booking.checkin_link_send',
      entity: 'booking',
      work: async (tx, input, ctx) => {
        const [booking] = await tx
          .select({
            id: bookings.id,
            label: bookings.label,
            status: bookings.status,
            arrivalDate: bookings.arrivalDate,
            departureDate: bookings.departureDate,
            guestEmail: bookings.guestEmail,
            guestNationality: bookings.guestNationality,
          })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!booking) throw new Error('booking not found in tenant');
        if (booking.status === 'cancelled') throw new Error('booking is cancelled');
        if (!booking.guestEmail) throw new Error('booking has no guest email');

        const { token, hash } = createCheckinToken(ctx.tenantId);
        await tx
          .update(bookings)
          .set({
            checkinTokenHash: hash,
            checkinTokenExpiresAt: checkinLinkExpiresAt(
              booking.arrivalDate,
              booking.departureDate,
              ctx.timezone,
            ),
          })
          .where(eq(bookings.id, input.bookingId));

        return {
          result: {
            token,
            to: booking.guestEmail,
            label: booking.label,
            arrivalDate: booking.arrivalDate,
            guestNationality: booking.guestNationality,
          },
          entityId: input.bookingId,
          // never the token or hash — only that a link went out, and where to
          before: { linkSent: false },
          after: { linkSent: true, to: booking.guestEmail },
        };
      },
    },
    rawInput,
  );
  if (!rotated.ok) return rotated;

  // React-cached: same context mutate() already resolved for this request
  const tenantCtx = await getTenantContext(tenantSlug);
  if (!tenantCtx) return err({ code: 'forbidden', message: 'Not a member of this tenant' });

  try {
    await sendMail(
      await precheckinLinkEmail({
        to: [rotated.value.to],
        // the guest's language, not the tenant's — default en when unknown
        locale: localeForNationality(rotated.value.guestNationality),
        tenantName: tenantCtx.tenantName,
        bookingLabel: rotated.value.label,
        arrivalDate: rotated.value.arrivalDate,
        link: `${appBaseUrl()}/c/${rotated.value.token}`,
      }),
    );
  } catch {
    return err({
      code: 'mail-failed',
      message: 'Email could not be sent; the link is still valid',
    });
  }

  // telemetry for the already-audited send — not a separate audited mutation
  const parsed = BookingIdSchema.parse(rawInput);
  await withTenant(tenantCtx.tenantId, (tx) =>
    tx
      .update(bookings)
      .set({ checkinLinkSentAt: new Date() })
      .where(eq(bookings.id, parsed.bookingId)),
  );

  revalidateBookingViews(tenantSlug);
  return { ok: true as const, value: parsed.bookingId };
}

const BookingDetailsInputSchema = z.object({ bookingId: z.string().uuid() });

/**
 * Fetch-on-open read for the booking details modal. Explicit column lists —
 * the token hash never leaves the server (only its presence as hasLink) and
 * guest rows exclude mrzRaw/signatureObjectKey (Hard Rule 2).
 */
export async function getBookingDetails(tenantSlug: string, rawInput: unknown) {
  return query<typeof BookingDetailsInputSchema, BookingDetails>(
    tenantSlug,
    {
      minRole: 'reception',
      schema: BookingDetailsInputSchema,
      work: async (tx, input) => {
        const [booking] = await tx
          .select({
            reservationNumber: bookings.reservationNumber,
            label: bookings.label,
            arrivalDate: bookings.arrivalDate,
            departureDate: bookings.departureDate,
            adults: bookings.adults,
            children: bookings.children,
            pets: bookings.pets,
            arrivalTime: bookings.arrivalTime,
            status: bookings.status,
            source: bookings.source,
            guestName: bookings.guestName,
            guestPhone: bookings.guestPhone,
            guestEmail: bookings.guestEmail,
            guestNationality: bookings.guestNationality,
            note: bookings.note,
            accommodationTypes: bookings.accommodationTypes,
            arrivedAt: bookings.arrivedAt,
            createdAt: bookings.createdAt,
            hasLink: sql<boolean>`${bookings.checkinTokenHash} is not null`,
            linkSentAt: bookings.checkinLinkSentAt,
            linkExpiresAt: bookings.checkinTokenExpiresAt,
          })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!booking) throw new Error('booking not found in tenant');

        const guestRows = await tx
          .select({
            id: guests.id,
            lastName: guests.lastName,
            firstName: guests.firstName,
            nationality: guests.nationality,
            documentType: guests.documentType,
            documentNumber: guests.documentNumber,
            birthDate: guests.birthDate,
            registeredAt: guests.registeredAt,
          })
          .from(guests)
          .where(eq(guests.bookingId, input.bookingId))
          .orderBy(asc(guests.lastName));

        const travelerRows = guestRows.length
          ? await tx
              .select({
                guestId: coTravelers.guestId,
                name: coTravelers.name,
                birthDate: coTravelers.birthDate,
              })
              .from(coTravelers)
              .where(
                inArray(
                  coTravelers.guestId,
                  guestRows.map((g) => g.id),
                ),
              )
              .orderBy(asc(coTravelers.birthDate))
          : [];

        const travelersByGuest = new Map<string, Array<{ name: string; birthDate: string }>>();
        for (const traveler of travelerRows) {
          const list = travelersByGuest.get(traveler.guestId) ?? [];
          list.push({ name: traveler.name, birthDate: traveler.birthDate });
          travelersByGuest.set(traveler.guestId, list);
        }

        return {
          reservationNumber: booking.reservationNumber,
          label: booking.label,
          arrivalDate: booking.arrivalDate,
          departureDate: booking.departureDate,
          adults: booking.adults,
          children: booking.children,
          pets: booking.pets,
          arrivalTime: booking.arrivalTime,
          status: booking.status,
          source: booking.source,
          guestName: booking.guestName,
          guestPhone: booking.guestPhone,
          guestEmail: booking.guestEmail,
          guestNationality: booking.guestNationality,
          note: booking.note,
          accommodationTypes: booking.accommodationTypes,
          arrivedAt: booking.arrivedAt?.toISOString() ?? null,
          createdAt: booking.createdAt.toISOString(),
          hasLink: booking.hasLink,
          linkSentAt: booking.linkSentAt?.toISOString() ?? null,
          linkExpiresAt: booking.linkExpiresAt?.toISOString() ?? null,
          guests: guestRows.map((guest) => ({
            id: guest.id,
            lastName: guest.lastName,
            firstName: guest.firstName,
            nationality: guest.nationality,
            documentType: guest.documentType,
            documentNumber: guest.documentNumber,
            birthDate: guest.birthDate,
            registered: guest.registeredAt !== null,
            coTravelers: travelersByGuest.get(guest.id) ?? [],
          })),
        };
      },
    },
    rawInput,
  );
}
