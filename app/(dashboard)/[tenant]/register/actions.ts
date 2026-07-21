'use server';

import { asc, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import type { FieldError, GuestDraft } from '@/lib/compliance';
import { engineFor } from '@/lib/compliance';
import { mutate, mutateWithContext } from '@/lib/mutate';
import { query } from '@/lib/query';
import { GuestUpdateSchema } from '@/lib/schemas/checkin';
import type { GuestDetails } from './guest-details';
import { toGuestDetails } from './guest-details';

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

export type GuestUpdateActionResult =
  | { ok: true }
  | { ok: false; code: string; message: string; fieldErrors?: FieldError[] };

/**
 * Register-entry correction. Every edit re-runs the country compliance
 * validation (Hard Rule 4) against the stored signature presence, recomputes
 * the Meldezettel flag, and lands as a full before/after audit diff. The MRZ
 * scan, signature, checksum confirmation and stay-event timestamps
 * (arrivalAt/registeredAt/checkedOutAt) are never touched by edits.
 */
export async function updateGuest(
  tenantSlug: string,
  rawInput: unknown,
): Promise<GuestUpdateActionResult> {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return { ok: false, code: 'forbidden', message: 'Not a member of this tenant' };

  const parsed = GuestUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'validation',
      message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  const input = parsed.data;

  // AT validation needs the signature presence, which only the stored record has.
  const [existing] = await withTenant(ctx.tenantId, (tx) =>
    tx
      .select({ signatureObjectKey: guests.signatureObjectKey })
      .from(guests)
      .where(eq(guests.id, input.guestId)),
  );
  if (!existing) return { ok: false, code: 'not-found', message: 'guest not found in tenant' };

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
    signatureObjectKey: existing.signatureObjectKey,
    coTravelers: input.coTravelers,
  };
  const validated = engine.validate(draft, { timezone: ctx.timezone });
  if (!validated.ok) {
    // A register-entry correction never captures a signature — that only happens
    // at (self-)check-in. The edit carries the stored signatureObjectKey forward
    // untouched, so a missing signature is a pre-existing gap this form cannot
    // resolve; it must not block correcting the other fields (it stays flagged
    // as its own compliance issue). Every other field error still blocks.
    const blocking = validated.error.filter((e) => e.field !== 'signatureObjectKey');
    if (blocking.length > 0) {
      return {
        ok: false,
        code: 'compliance',
        message: 'Required fields missing or invalid',
        fieldErrors: blocking,
      };
    }
  }

  const meldezettelRequired = engine
    .requiredFields(draft, { timezone: ctx.timezone })
    .some((f) => f.reason === 'meldezettel-required');

  const result = await mutateWithContext(
    ctx,
    {
      minRole: 'reception',
      schema: GuestUpdateSchema,
      action: 'guest.update',
      entity: 'guest',
      work: async (tx, data) => {
        const [before] = await tx
          .select({
            documentType: guests.documentType,
            documentNumber: guests.documentNumber,
            issuingState: guests.issuingState,
            nationality: guests.nationality,
            lastName: guests.lastName,
            firstName: guests.firstName,
            birthDate: guests.birthDate,
            gender: guests.gender,
            addressStreet: guests.addressStreet,
            addressCity: guests.addressCity,
            addressPostalCode: guests.addressPostalCode,
            addressCountry: guests.addressCountry,
            arrivalDate: guests.arrivalDate,
            departureDate: guests.departureDate,
            visaNumber: guests.visaNumber,
            purposeCode: guests.purposeCode,
            meldezettelRequired: guests.meldezettelRequired,
          })
          .from(guests)
          .where(eq(guests.id, data.guestId));
        if (!before) throw new Error('guest not found in tenant');

        const beforeTravelers = await tx
          .select({ name: coTravelers.name, birthDate: coTravelers.birthDate })
          .from(coTravelers)
          .where(eq(coTravelers.guestId, data.guestId))
          .orderBy(asc(coTravelers.birthDate));

        const after = {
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
          meldezettelRequired,
        };

        await tx
          .update(guests)
          .set({ ...after, updatedAt: new Date() })
          .where(eq(guests.id, data.guestId));

        // co-traveler rows are replaced wholesale — the diff carries both lists
        await tx.delete(coTravelers).where(eq(coTravelers.guestId, data.guestId));
        if (data.coTravelers.length > 0) {
          await tx.insert(coTravelers).values(
            data.coTravelers.map((c) => ({
              tenantId: ctx.tenantId,
              guestId: data.guestId,
              name: c.name,
              birthDate: c.birthDate,
            })),
          );
        }

        return {
          result: data.guestId,
          entityId: data.guestId,
          before: { ...before, coTravelers: beforeTravelers },
          after: { ...after, coTravelers: data.coTravelers },
        };
      },
    },
    rawInput,
  );

  if (!result.ok) return { ok: false, code: result.error.code, message: result.error.message };
  revalidatePath(`/${tenantSlug}/register`);
  return { ok: true };
}

const GuestDetailsInputSchema = z.object({ guestId: z.string().uuid() });

/**
 * Fetch-on-open read for the register details modal. Explicit column list only
 * (Hard Rule 2): mrzRaw and signatureObjectKey must never leave the server —
 * the whitelist is pinned by toGuestDetails and its unit test.
 */
export async function getGuestDetails(tenantSlug: string, rawInput: unknown) {
  return query<typeof GuestDetailsInputSchema, GuestDetails>(
    tenantSlug,
    {
      minRole: 'reception',
      schema: GuestDetailsInputSchema,
      work: async (tx, input) => {
        const [guest] = await tx
          .select({
            documentType: guests.documentType,
            documentNumber: guests.documentNumber,
            issuingState: guests.issuingState,
            nationality: guests.nationality,
            lastName: guests.lastName,
            firstName: guests.firstName,
            birthDate: guests.birthDate,
            gender: guests.gender,
            addressStreet: guests.addressStreet,
            addressCity: guests.addressCity,
            addressPostalCode: guests.addressPostalCode,
            addressCountry: guests.addressCountry,
            arrivalDate: guests.arrivalDate,
            departureDate: guests.departureDate,
            actualDepartureDate: guests.actualDepartureDate,
            visaNumber: guests.visaNumber,
            purposeCode: guests.purposeCode,
            meldezettelRequired: guests.meldezettelRequired,
            confirmedDespiteChecksum: guests.confirmedDespiteChecksum,
            arrivalAt: guests.arrivalAt,
            registeredAt: guests.registeredAt,
            checkedOutAt: guests.checkedOutAt,
          })
          .from(guests)
          .where(eq(guests.id, input.guestId));
        if (!guest) throw new Error('guest not found in tenant');

        const travelers = await tx
          .select({ name: coTravelers.name, birthDate: coTravelers.birthDate })
          .from(coTravelers)
          .where(eq(coTravelers.guestId, input.guestId))
          .orderBy(asc(coTravelers.birthDate));

        return toGuestDetails(guest, travelers);
      },
    },
    rawInput,
  );
}
