'use server';

import { randomUUID } from 'crypto';
import { eq } from 'drizzle-orm';
import { bookings, coTravelers as coTravelersTable, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import type { FieldError, GuestDraft } from '@/lib/compliance';
import { engineFor } from '@/lib/compliance';
import { mutateWithContext } from '@/lib/mutate';
import { parseMrz } from '@/lib/mrz';
import { CheckInSchema } from '@/lib/schemas/checkin';
import { putSignature, signatureObjectKey } from '@/lib/storage/s3';

export type CheckInActionResult =
  | { ok: true; guestId: string }
  | { ok: false; code: string; message: string; fieldErrors?: FieldError[] };

export async function checkInGuest(
  tenantSlug: string,
  rawInput: unknown,
): Promise<CheckInActionResult> {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return { ok: false, code: 'forbidden', message: 'Not a member of this tenant' };

  const parsed = CheckInSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'validation',
      message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  const input = parsed.data;

  // Hard Rule 3: client-extracted MRZ data is untrusted — re-run the check-digit
  // validation server-side; failures require explicit human confirmation.
  if (input.mrzRaw) {
    const mrz = parseMrz(input.mrzRaw);
    if (!mrz.ok) {
      return { ok: false, code: 'mrz-invalid', message: mrz.error.message };
    }
    if (!mrz.value.valid && !input.confirmedDespiteChecksum) {
      return {
        ok: false,
        code: 'checksum-failed',
        message: 'MRZ check digits failed server-side validation; explicit confirmation required',
      };
    }
  }

  const engine = engineFor(ctx.country);
  const draft: GuestDraft = {
    nationality: input.nationality,
    documentType: input.documentType,
    documentNumber: input.documentNumber,
    firstName: input.firstName,
    lastName: input.lastName,
    birthDate: input.birthDate,
    gender: input.gender ?? null,
    homeAddress: {
      street: input.addressStreet ?? undefined,
      city: input.addressCity ?? undefined,
      postalCode: input.addressPostalCode ?? undefined,
      country: input.addressCountry ?? undefined,
    },
    arrivalDate: input.arrivalDate,
    departureDate: input.departureDate ?? null,
    visaNumber: input.visaNumber ?? null,
    purposeCode: input.purposeCode ?? null,
    // presence is what validate() checks; the object is uploaded below
    signatureObjectKey: input.signatureDataUrl ? 'pending-upload' : null,
    coTravelers: input.coTravelers,
  };
  const validated = engine.validate(draft, { timezone: ctx.timezone });
  if (!validated.ok) {
    return {
      ok: false,
      code: 'compliance',
      message: 'Required fields missing or invalid',
      fieldErrors: validated.error,
    };
  }

  const guestId = randomUUID();

  // Object-storage I/O stays OUTSIDE withTenant — never hold a pooled
  // transaction open across network I/O to S3.
  let signatureKey: string | null = null;
  if (input.signatureDataUrl) {
    signatureKey = signatureObjectKey(ctx.tenantId, guestId);
    const base64 = input.signatureDataUrl.slice('data:image/png;base64,'.length);
    await putSignature(signatureKey, Buffer.from(base64, 'base64'));
  }

  const meldezettelRequired = engine
    .requiredFields(draft, { timezone: ctx.timezone })
    .some((f) => f.reason === 'meldezettel-required');

  const result = await mutateWithContext(
    ctx,
    {
      minRole: 'reception',
      schema: CheckInSchema,
      action: 'guest.checkin',
      entity: 'guest',
      work: async (tx, data) => {
        // RLS-scoped lookup: a bookingId from another tenant is simply not found
        if (data.bookingId) {
          const [booking] = await tx
            .select({ id: bookings.id, status: bookings.status })
            .from(bookings)
            .where(eq(bookings.id, data.bookingId))
            .limit(1);
          if (!booking) throw new Error('booking not found in tenant');
          if (booking.status === 'cancelled') throw new Error('booking is cancelled');
        }
        const now = new Date();
        await tx.insert(guests).values({
          id: guestId,
          tenantId: ctx.tenantId,
          bookingId: data.bookingId ?? null,
          mrzRaw: data.mrzRaw ?? null,
          documentType: data.documentType,
          documentNumber: data.documentNumber,
          issuingState: data.issuingState ?? null,
          nationality: data.nationality,
          lastName: data.lastName,
          firstName: data.firstName,
          birthDate: data.birthDate,
          gender: data.gender ?? null,
          addressStreet: data.addressStreet ?? null,
          addressCity: data.addressCity ?? null,
          addressPostalCode: data.addressPostalCode ?? null,
          addressCountry: data.addressCountry ?? null,
          arrivalDate: data.arrivalDate,
          departureDate: data.departureDate ?? null,
          visaNumber: data.visaNumber ?? null,
          purposeCode: data.purposeCode ?? null,
          signatureObjectKey: signatureKey,
          meldezettelRequired,
          arrivalAt: now,
          registeredAt: now,
          confirmedDespiteChecksum: data.confirmedDespiteChecksum,
        });
        if (data.coTravelers.length > 0) {
          await tx.insert(coTravelersTable).values(
            data.coTravelers.map((c) => ({
              tenantId: ctx.tenantId,
              guestId,
              name: c.name,
              birthDate: c.birthDate,
            })),
          );
        }
        return {
          result: guestId,
          entityId: guestId,
          after: {
            bookingId: data.bookingId ?? null,
            documentNumber: data.documentNumber,
            nationality: data.nationality,
            lastName: data.lastName,
            firstName: data.firstName,
            arrivalDate: data.arrivalDate,
            departureDate: data.departureDate ?? null,
            coTravelers: data.coTravelers.length,
            signature: signatureKey != null,
            confirmedDespiteChecksum: data.confirmedDespiteChecksum,
            meldezettelRequired,
          },
        };
      },
    },
    rawInput,
  );

  if (!result.ok) return { ok: false, code: result.error.code, message: result.error.message };
  return { ok: true, guestId: result.value };
}
