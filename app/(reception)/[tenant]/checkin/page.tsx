import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { getNationalities, getPurposeCodes } from '@/db/reference';
import { bookings } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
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
  searchParams: Promise<{ booking?: string }>;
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
  // unknown/foreign/cancelled booking id degrades to a blank form.
  const { booking: bookingParam } = await searchParams;
  let prefill: CheckinPrefill | null = null;
  if (bookingParam && UUID.test(bookingParam)) {
    const [booking] = await withTenant(ctx.tenantId, (tx) =>
      tx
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
        .limit(1),
    );
    if (booking && booking.status !== 'cancelled') {
      prefill = {
        bookingId: booking.id,
        bookingLabel: booking.reservationNumber
          ? `${booking.reservationNumber} — ${booking.label}`
          : booking.label,
        ...splitGuestName(booking.guestName ?? ''),
        arrivalDate: booking.arrivalDate,
        departureDate: booking.departureDate ?? '',
      };
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t('title')}</h1>
      <CheckinForm
        tenantSlug={tenant}
        country={ctx.country}
        timezone={ctx.timezone}
        purposeCodes={purposeCodes.map((p) => ({ code: p.code, name: p.nameEn }))}
        nationalities={nationalities}
        prefill={prefill}
      />
    </div>
  );
}
