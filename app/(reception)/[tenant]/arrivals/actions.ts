'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { bookings } from '@/db/schema';
import { mutate } from '@/lib/mutate';

const MarkArrivedSchema = z.object({ bookingId: z.string().uuid() });

/**
 * Reception "Arrived" confirmation: flips only the booking status. The
 * pre-checked-in register entries stay pending — each guest is completed
 * individually through the reception check-in (which prefills their
 * self-check-in data and sets registered_at on save).
 */
export async function markArrived(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: MarkArrivedSchema,
      action: 'booking.arrived',
      entity: 'booking',
      work: async (tx, input) => {
        const [booking] = await tx
          .select({ id: bookings.id, status: bookings.status })
          .from(bookings)
          .where(eq(bookings.id, input.bookingId));
        if (!booking) throw new Error('booking not found in tenant');
        if (booking.status === 'cancelled') throw new Error('booking is cancelled');

        const now = new Date();

        await tx
          .update(bookings)
          .set({ status: 'arrived', arrivedAt: now })
          .where(eq(bookings.id, input.bookingId));

        return {
          result: input.bookingId,
          entityId: input.bookingId,
          before: { status: booking.status },
          after: { status: 'arrived', arrivedAt: now.toISOString() },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/arrivals`);
  return result;
}
