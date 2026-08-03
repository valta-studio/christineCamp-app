import { and, asc, eq, isNull } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { getNationalities, getPurposeCodes } from '@/db/reference';
import { bookings, coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { ToastProvider } from '@/components/ui/toast';
import { documentTypeLabel } from '@/lib/schemas/checkin';
import { CheckinForm, type CheckinPrefill } from './checkin-form';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Booking contact names are stored as one string; assume "First(s) Last". */
function splitGuestName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const lastName = parts.at(-1) ?? '';
  return { firstName: parts.slice(0, -1).join(' '), lastName };
}

export default async function CheckinPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ booking?: string; guest?: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('checkin');
  const locale = await getLocale();
  const purposeCodes = ctx.country === 'CZ' ? await getPurposeCodes() : [];
  const nationalities = (await getNationalities()).map((n) => ({
    code: n.code,
    name: locale === 'de' ? n.nameDe : locale === 'cs' ? n.nameCs : n.nameEn,
  }));

  // Optional prefill when the check-in was opened from a booking row; an
  // unknown/foreign/cancelled booking id degrades to a blank form. When the
  // booking has pending self-check-in entries (registered_at IS NULL), the
  // whole form is prefilled from the guest so reception only confirms it —
  // ?guest= picks a specific one, otherwise the oldest pending entry is used.
  const { booking: bookingParam, guest: guestParam } = await searchParams;
  let prefill: CheckinPrefill | null = null;
  if (bookingParam && UUID.test(bookingParam)) {
    prefill = await withTenant(ctx.tenantId, async (tx) => {
      const [booking] = await tx
        .select({
          id: bookings.id,
          label: bookings.label,
          reservationNumber: bookings.reservationNumber,
          guestName: bookings.guestName,
          arrivalDate: bookings.arrivalDate,
          departureDate: bookings.departureDate,
          status: bookings.status,
        })
        .from(bookings)
        .where(eq(bookings.id, bookingParam))
        .limit(1);
      if (!booking || booking.status === 'cancelled') return null;

      const bookingLabel = booking.reservationNumber
        ? `${booking.reservationNumber} — ${booking.label}`
        : booking.label;
      const base: CheckinPrefill = {
        bookingId: booking.id,
        bookingLabel,
        ...splitGuestName(booking.guestName ?? ''),
        arrivalDate: booking.arrivalDate,
        departureDate: booking.departureDate ?? '',
      };

      const pending = await tx
        .select()
        .from(guests)
        .where(and(eq(guests.bookingId, booking.id), isNull(guests.registeredAt)))
        .orderBy(asc(guests.createdAt));
      const guest =
        guestParam && UUID.test(guestParam)
          ? pending.find((g) => g.id === guestParam)
          : pending[0];
      if (!guest) return base;

      const travelers = await tx
        .select({ name: coTravelers.name, birthDate: coTravelers.birthDate })
        .from(coTravelers)
        .where(eq(coTravelers.guestId, guest.id));

      return {
        ...base,
        guestId: guest.id,
        mrzRaw: guest.mrzRaw ?? '',
        // legacy/raw-MRZ values are normalised into the form's enum
        documentType: documentTypeLabel(guest.documentType),
        documentNumber: guest.documentNumber,
        issuingState: guest.issuingState ?? '',
        nationality: guest.nationality,
        lastName: guest.lastName,
        firstName: guest.firstName,
        birthDate: guest.birthDate,
        gender: guest.gender ?? '',
        addressStreet: guest.addressStreet ?? '',
        addressCity: guest.addressCity ?? '',
        addressPostalCode: guest.addressPostalCode ?? '',
        addressCountry: guest.addressCountry ?? '',
        arrivalDate: guest.arrivalDate,
        departureDate: guest.departureDate ?? base.departureDate,
        visaNumber: guest.visaNumber ?? '',
        purposeCode: guest.purposeCode ?? '',
        coTravelers: travelers,
      };
    });
  }

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t('title')}</h1>
      {/* the provider sits outside the keyed form so the success toast
          survives the post-save form remount */}
      <ToastProvider>
        <CheckinForm
          // soft navigation between prefill targets must remount the form —
          // its field state is initialised once from the prefill prop
          key={prefill?.guestId ?? prefill?.bookingId ?? 'blank'}
          tenantSlug={tenant}
          country={ctx.country}
          timezone={ctx.timezone}
          purposeCodes={purposeCodes.map((p) => ({ code: p.code, name: p.nameEn }))}
          nationalities={nationalities}
          prefill={prefill}
        />
      </ToastProvider>
    </div>
  );
}
