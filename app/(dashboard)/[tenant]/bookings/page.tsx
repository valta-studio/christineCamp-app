import { desc, eq, isNull, sql } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { bookings, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { CheckinLinkControls, NewBookingForm } from './booking-controls';

export default async function BookingsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('bookings');

  const rows = await withTenant(ctx.tenantId, (tx) =>
    tx
      .select({
        booking: bookings,
        pendingGuests: sql<number>`count(${guests.id}) filter (where ${isNull(guests.registeredAt)})`.mapWith(Number),
        totalGuests: sql<number>`count(${guests.id})`.mapWith(Number),
      })
      .from(bookings)
      .leftJoin(guests, eq(guests.bookingId, bookings.id))
      .groupBy(bookings.id)
      .orderBy(desc(bookings.arrivalDate))
      .limit(200),
  );

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>

      <div className="mb-6">
        <NewBookingForm tenantSlug={tenant} />
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-neutral-300 text-left">
            <th className="py-2 pr-3">{t('label')}</th>
            <th className="py-2 pr-3">{t('stay')}</th>
            <th className="py-2 pr-3">{t('status')}</th>
            <th className="py-2 pr-3">{t('preCheckedIn')}</th>
            <th className="py-2 pr-3">{t('checkinLink')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ booking, pendingGuests, totalGuests }) => (
            <tr key={booking.id} data-testid="booking-row" className="border-b border-neutral-200">
              <td className="py-2 pr-3 font-medium">{booking.label}</td>
              <td className="py-2 pr-3">
                {booking.arrivalDate} → {booking.departureDate ?? '…'}
              </td>
              <td className="py-2 pr-3">
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">
                  {t(`statuses.${booking.status}`)}
                </span>
              </td>
              <td className="py-2 pr-3">
                {totalGuests > 0 ? t('guestCounts', { pending: pendingGuests, total: totalGuests }) : '—'}
              </td>
              <td className="py-2 pr-3">
                <CheckinLinkControls
                  tenantSlug={tenant}
                  bookingId={booking.id}
                  hasLink={booking.checkinTokenHash !== null}
                />
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="py-6 text-center text-neutral-500">
                {t('empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
