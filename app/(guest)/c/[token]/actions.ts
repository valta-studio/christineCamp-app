'use server';

import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { bookings, coTravelers as coTravelersTable, guests, tenants } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';
import { withTenant } from '@/db/with-tenant';
import { audit } from '@/lib/audit';
import { parseCheckinToken } from '@/lib/checkin-token';
import type { FieldError, GuestDraft } from '@/lib/compliance';
import { engineFor } from '@/lib/compliance';
import { parseMrz } from '@/lib/mrz';
import { SelfCheckInSchema } from '@/lib/schemas/self-checkin';
import { deleteSignature, putSignature, signatureObjectKey } from '@/lib/storage/s3';

/** Audit actor for records created by the guest through a pre-arrival link. */
const GUEST_ACTOR = 'guest:self-checkin';

export type SelfCheckInResult =
  | { ok: true }
  | { ok: false; code: string; message: string; fieldErrors?: FieldError[] };

/**
 * Token-authenticated guest submission. No session: the pre-arrival link IS
 * the capability; everything runs inside the tenant context encoded in it
 * (Hard Rule 1). The record stays unregistered (registered_at null) until
 * reception confirms arrival.
 */
export async function submitSelfCheckin(rawInput: unknown): Promise<SelfCheckInResult> {
  const parsed = SelfCheckInSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'validation',
      message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  const input = parsed.data;

  const token = parseCheckinToken(input.token);
  if (!token) return { ok: false, code: 'invalid-token', message: 'Invalid check-in link' };

  const booking = await withTenant(token.tenantId, async (tx) => {
    const [row] = await tx
      .select({
        id: bookings.id,
        arrivalDate: bookings.arrivalDate,
        status: bookings.status,
        expiresAt: bookings.checkinTokenExpiresAt,
        country: tenants.country,
        timezone: tenants.timezone,
      })
      .from(bookings)
      .innerJoin(tenants, eq(tenants.id, bookings.tenantId))
      .where(eq(bookings.checkinTokenHash, token.secretHash));
    return row ?? null;
  });
  // expired looks exactly like invalid — never hint that a booking exists
  if (
    !booking ||
    booking.status === 'cancelled' ||
    (booking.expiresAt !== null && booking.expiresAt < new Date())
  ) {
    return { ok: false, code: 'invalid-token', message: 'Invalid check-in link' };
  }
  const tenant = { country: booking.country, timezone: booking.timezone };

  // Hard Rule 3: re-validate client-extracted MRZ server-side. A guest cannot
  // confirm past a failed checksum (that stays a trained-staff decision) —
  // the wizard drops the MRZ and continues with manual entry instead.
  if (input.mrzRaw) {
    const mrz = parseMrz(input.mrzRaw);
    if (!mrz.ok || !mrz.value.valid) {
      return {
        ok: false,
        code: 'mrz-rejected',
        message: 'Document could not be verified — please enter the details manually',
      };
    }
  }

  const engine = engineFor(tenant.country);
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
    arrivalDate: booking.arrivalDate,
    departureDate: input.departureDate ?? null,
    visaNumber: input.visaNumber ?? null,
    purposeCode: input.purposeCode ?? null,
    signatureObjectKey: input.signatureDataUrl ? 'pending-upload' : null,
    coTravelers: input.coTravelers,
  };
  const validated = engine.validate(draft, { timezone: tenant.timezone });
  if (!validated.ok) {
    return {
      ok: false,
      code: 'compliance',
      message: 'Required fields missing or invalid',
      fieldErrors: validated.error,
    };
  }

  // Duplicate guard: the link stays valid until the end of the stay, so a
  // re-opened wizard (or a flaky-connection double-submit) can resubmit the
  // same person. Same document number on the same booking = already checked
  // in; the "check in another" flow is for further guests with their own
  // documents.
  const alreadyCheckedIn = async (tx: TenantTx) => {
    const [existing] = await tx
      .select({ id: guests.id })
      .from(guests)
      .where(
        and(
          eq(guests.bookingId, booking.id),
          sql`lower(${guests.documentNumber}) = lower(${input.documentNumber})`,
        ),
      )
      .limit(1);
    return existing !== undefined;
  };
  const duplicateResult: SelfCheckInResult = {
    ok: false,
    code: 'duplicate-guest',
    message: 'This guest has already been checked in for this booking',
  };
  if (await withTenant(token.tenantId, alreadyCheckedIn)) return duplicateResult;

  const guestId = randomUUID();

  // Object-storage I/O stays OUTSIDE withTenant (no pooled tx across S3 I/O).
  let signatureKey: string | null = null;
  if (input.signatureDataUrl) {
    signatureKey = signatureObjectKey(token.tenantId, guestId);
    const base64 = input.signatureDataUrl.slice('data:image/png;base64,'.length);
    await putSignature(signatureKey, Buffer.from(base64, 'base64'));
  }

  const meldezettelRequired = engine
    .requiredFields(draft, { timezone: tenant.timezone })
    .some((f) => f.reason === 'meldezettel-required');

  const inserted = await withTenant(token.tenantId, async (tx) => {
    // re-check inside the transaction — two parallel submits can both pass
    // the pre-check above
    if (await alreadyCheckedIn(tx)) return false;
    await tx.insert(guests).values({
      id: guestId,
      tenantId: token.tenantId,
      bookingId: booking.id,
      mrzRaw: input.mrzRaw ?? null,
      documentType: input.documentType,
      documentNumber: input.documentNumber,
      issuingState: input.issuingState ?? null,
      nationality: input.nationality,
      lastName: input.lastName,
      firstName: input.firstName,
      birthDate: input.birthDate,
      gender: input.gender ?? null,
      addressStreet: input.addressStreet ?? null,
      addressCity: input.addressCity ?? null,
      addressPostalCode: input.addressPostalCode ?? null,
      addressCountry: input.addressCountry ?? null,
      arrivalDate: booking.arrivalDate,
      departureDate: input.departureDate ?? null,
      visaNumber: input.visaNumber ?? null,
      purposeCode: input.purposeCode ?? null,
      signatureObjectKey: signatureKey,
      meldezettelRequired,
      // NOT registered yet: reception's "Arrived" confirmation completes the
      // register entry and starts the statutory clocks at the real arrival.
      registeredAt: null,
    });
    if (input.coTravelers.length > 0) {
      await tx.insert(coTravelersTable).values(
        input.coTravelers.map((c) => ({
          tenantId: token.tenantId,
          guestId,
          name: c.name,
          birthDate: c.birthDate,
        })),
      );
    }
    await audit(tx, {
      tenantId: token.tenantId,
      actorUserId: GUEST_ACTOR,
      action: 'guest.self_checkin',
      entity: 'guest',
      entityId: guestId,
      diff: {
        bookingId: { from: null, to: booking.id },
        documentNumber: { from: null, to: input.documentNumber },
        nationality: { from: null, to: input.nationality },
        lastName: { from: null, to: input.lastName },
        firstName: { from: null, to: input.firstName },
        coTravelers: { from: null, to: input.coTravelers.length },
        signature: { from: null, to: signatureKey !== null },
      },
    });
    return true;
  });

  if (!inserted) {
    // lost the race after uploading — don't leave the orphaned signature behind
    if (signatureKey) await deleteSignature(signatureKey);
    return duplicateResult;
  }

  return { ok: true };
}
