import { z } from 'zod';
import { CheckInSchema } from './checkin';

/**
 * Guest self-check-in (task 2.5) — one schema per legal form. Same statutory
 * fields as the reception check-in, but: the stay's arrival date comes from
 * the booking (server-side), and there is no checksum-override — a guest can
 * never confirm a failed MRZ checksum, only fall back to manual entry.
 */
export const SelfCheckInSchema = CheckInSchema.omit({
  arrivalDate: true,
  confirmedDespiteChecksum: true,
}).extend({
  token: z.string().min(20).max(200),
});

export type SelfCheckInInput = z.input<typeof SelfCheckInSchema>;
