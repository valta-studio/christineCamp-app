'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { guests } from '@/db/schema';
import { mutate } from '@/lib/mutate';

const CheckoutSchema = z.object({
  guestId: z.string().uuid(),
  actualDepartureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function checkoutGuest(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(tenantSlug, {
    minRole: 'reception',
    schema: CheckoutSchema,
    action: 'guest.checkout',
    entity: 'guest',
    work: async (tx, input) => {
      const [before] = await tx
        .select({
          actualDepartureDate: guests.actualDepartureDate,
          checkedOutAt: guests.checkedOutAt,
        })
        .from(guests)
        .where(eq(guests.id, input.guestId));
      if (!before) throw new Error('guest not found in tenant');

      const now = new Date();
      await tx
        .update(guests)
        .set({
          actualDepartureDate: input.actualDepartureDate,
          checkedOutAt: now,
          updatedAt: now,
        })
        .where(eq(guests.id, input.guestId));

      return {
        result: input.guestId,
        entityId: input.guestId,
        before: before as Record<string, unknown>,
        after: {
          actualDepartureDate: input.actualDepartureDate,
          checkedOutAt: now.toISOString(),
        },
      };
    },
  }, rawInput);

  if (result.ok) revalidatePath(`/${tenantSlug}/register`);
  return result;
}
