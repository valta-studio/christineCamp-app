'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { bookings, guests } from '@/db/schema';
import { audit } from '@/lib/audit';
import { mutate } from '@/lib/mutate';

const MarkArrivedSchema = z.object({ bookingId: z.string().uuid() });

/**
 * Reception "Arrived" confirmation (task 2.5): the physical arrival completes
 * every pre-checked-in register entry on the booking — registered_at is set
 * NOW, and the statutory clocks (AT 24h, CZ 3 working days) start from the
 * real arrival, not from when the guest filled the wizard at home.
 */
export async function markArrived(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'reception',
      schema: MarkArrivedSchema,
      action: 'booking.arrived',
      entity: 'booking',
      work: async (tx, input, ctx) => {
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

        // arrival_date (the guest-declared statutory stay start) is preserved:
        // silently restamping it with the confirm-click date would shift the
        // CZ working-day deadline (e.g. a confirmation just after midnight).
        // Corrections go through the audited guest edit dialog instead.
        const registered = await tx
          .update(guests)
          .set({ arrivalAt: now, registeredAt: now, updatedAt: now })
          .where(and(eq(guests.bookingId, input.bookingId), isNull(guests.registeredAt)))
          .returning({ id: guests.id });

        // Hard Rule 7: each completed register entry is a guest-record
        // mutation and gets its own audit row (the pipeline's audit row
        // covers only the booking status change).
        for (const g of registered) {
          await audit(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: 'guest.registered',
            entity: 'guest',
            entityId: g.id,
            diff: {
              registeredAt: { from: null, to: now.toISOString() },
              arrivalAt: { from: null, to: now.toISOString() },
            },
          });
        }

        return {
          result: registered.map((g) => g.id),
          entityId: input.bookingId,
          before: { status: booking.status },
          after: {
            status: 'arrived',
            arrivedAt: now.toISOString(),
            registeredGuests: registered.length,
          },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/arrivals`);
  return result;
}
