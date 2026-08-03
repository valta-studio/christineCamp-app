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

  // Confirming a pending self-check-in: the existing register entry is
  // completed in place. Read it up front — its stored signature must count
  // for the compliance validation when the guest doesn't sign again.
  let existing: { signatureObjectKey: string | null } | null = null;
  if (input.guestId) {
    const [row] = await withTenant(ctx.tenantId, (tx) =>
      tx
        .select({
          id: guests.id,
          registeredAt: guests.registeredAt,
          signatureObjectKey: guests.signatureObjectKey,
        })
        .from(guests)
        .where(eq(guests.id, input.guestId as string))
        .limit(1),
    );
    if (!row) return { ok: false, code: 'not-found', message: 'guest not found in tenant' };
    if (row.registeredAt) {
      return { ok: false, code: 'already-registered', message: 'guest is already registered' };
    }
    existing = { signatureObjectKey: row.signatureObjectKey };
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
    // presence is what validate() checks; the object is uploaded below —
    // a signature captured during self-check-in satisfies the requirement
    signatureObjectKey: input.signatureDataUrl
      ? 'pending-upload'
      : (existing?.signatureObjectKey ?? null),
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

  const guestId = input.guestId ?? randomUUID();

  // Object-storage I/O stays OUTSIDE withTenant — never hold a pooled
  // transaction open across network I/O to S3. A fresh signature on an
  // existing guest overwrites the same object key in place.
  let signatureKey: string | null = existing?.signatureObjectKey ?? null;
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
        const values = {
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
          // the statutory clocks (AT 24h, CZ 3 working days) start from the
          // real arrival at the desk, not from the self-check-in submission
          arrivalAt: now,
          registeredAt: now,
          confirmedDespiteChecksum: data.confirmedDespiteChecksum,
        };

        let before: Record<string, unknown> | undefined;
        if (data.guestId) {
          // Race guard: re-check inside the transaction that the pending
          // entry still exists and wasn't registered by someone else.
          const [current] = await tx
            .select({
              registeredAt: guests.registeredAt,
              lastName: guests.lastName,
              firstName: guests.firstName,
              nationality: guests.nationality,
              documentNumber: guests.documentNumber,
              arrivalDate: guests.arrivalDate,
              departureDate: guests.departureDate,
            })
            .from(guests)
            .where(eq(guests.id, data.guestId))
            .limit(1);
          if (!current) throw new Error('guest not found in tenant');
          if (current.registeredAt) throw new Error('guest is already registered');
          before = { ...current, registeredAt: null };
          await tx
            .update(guests)
            .set({ ...values, updatedAt: now })
            .where(eq(guests.id, data.guestId));
          // the form's co-traveler list replaces the self-check-in one
          await tx.delete(coTravelersTable).where(eq(coTravelersTable.guestId, data.guestId));
        } else {
          await tx.insert(guests).values({ id: guestId, tenantId: ctx.tenantId, ...values });
        }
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
          before,
          after: {
            bookingId: data.bookingId ?? null,
            documentNumber: data.documentNumber,
            nationality: data.nationality,
            lastName: data.lastName,
            firstName: data.firstName,
            arrivalDate: data.arrivalDate,
            departureDate: data.departureDate ?? null,
            registeredAt: now.toISOString(),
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
