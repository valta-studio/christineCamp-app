'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { bookings } from '@/db/schema';
import { createCheckinToken } from '@/lib/checkin-token';
import { mutate } from '@/lib/mutate';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const CreateBookingSchema = z
  .object({
    label: z.string().trim().min(1).max(200),
    arrivalDate: z.string().regex(ISO_DATE),
    departureDate: z.string().regex(ISO_DATE).nullable(),
  })
  .refine((b) => b.departureDate === null || b.departureDate >= b.arrivalDate, {
    message: 'departure must not be before arrival',
    path: ['departureDate'],
  });

export async function createBooking(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: CreateBookingSchema,
      action: 'booking.create',
      entity: 'booking',
      work: async (tx, input, ctx) => {
        const [row] = await tx
          .insert(bookings)
          .values({
            tenantId: ctx.tenantId,
            label: input.label,
            arrivalDate: input.arrivalDate,
            departureDate: input.departureDate,
          })
          .returning({ id: bookings.id });
        if (!row) throw new Error('booking insert returned no row');
        return { result: row.id, entityId: row.id, after: input as Record<string, unknown> };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/bookings`);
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
          .select({ id: bookings.id, hadToken: bookings.checkinTokenHash })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!booking) throw new Error('booking not found in tenant');

        const { token, hash } = createCheckinToken(ctx.tenantId);
        await tx
          .update(bookings)
          .set({ checkinTokenHash: hash })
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

  if (result.ok) revalidatePath(`/${tenantSlug}/bookings`);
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
          .set({ checkinTokenHash: null })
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

  if (result.ok) revalidatePath(`/${tenantSlug}/bookings`);
  return result;
}
