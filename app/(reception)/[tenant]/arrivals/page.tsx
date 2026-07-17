import { asc, inArray, ne } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { bookings, coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { ArrivedButton } from './arrived-button';

/**
 * Reception arrivals board (task 2.5): expected bookings with their
 * pre-checked-in guests. Fields arrive pre-filled from the guest wizard;
 * confirming "Arrived" completes the register entries (sets registered_at).
 */
export default async function ArrivalsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('arrivals');

  const data = await withTenant(ctx.tenantId, async (tx) => {
    const bookingRows = await tx
      .select()
      .from(bookings)
      .where(ne(bookings.status, 'cancelled'))
      .orderBy(asc(bookings.arrivalDate))
      .limit(100);

    const guestRows = bookingRows.length
      ? await tx
          .select()
          .from(guests)
          .where(
            inArray(
              guests.bookingId,
              bookingRows.map((b) => b.id),
            ),
          )
      : [];
    const travelerRows = guestRows.length
      ? await tx
          .select()
          .from(coTravelers)
          .where(
            inArray(
              coTravelers.guestId,
              guestRows.map((g) => g.id),
            ),
          )
      : [];

    return { bookingRows, guestRows, travelerRows };
  });

  const guestsByBooking = new Map<string, typeof data.guestRows>();
  for (const g of data.guestRows) {
    if (!g.bookingId) continue;
    const list = guestsByBooking.get(g.bookingId) ?? [];
    list.push(g);
    guestsByBooking.set(g.bookingId, list);
  }
  const travelersByGuest = new Map<string, typeof data.travelerRows>();
  for (const c of data.travelerRows) {
    const list = travelersByGuest.get(c.guestId) ?? [];
    list.push(c);
    travelersByGuest.set(c.guestId, list);
  }

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">{t('title')}</h1>

      <div className="flex flex-col gap-4">
        {data.bookingRows.map((booking) => {
          const bookingGuests = guestsByBooking.get(booking.id) ?? [];
          const pending = bookingGuests.filter((g) => !g.registeredAt);
          return (
            <section
              key={booking.id}
              data-testid="arrival-booking"
              className="rounded border border-neutral-200 p-4"
            >
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <span className="font-semibold">{booking.label}</span>
                  <span className="ml-3 text-sm text-neutral-600">
                    {booking.arrivalDate} → {booking.departureDate ?? '…'}
                  </span>
                </div>
                {booking.status === 'arrived' ? (
                  <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">
                    {t('arrived')}
                  </span>
                ) : (
                  <ArrivedButton tenantSlug={tenant} bookingId={booking.id} />
                )}
              </div>

              {bookingGuests.length === 0 ? (
                <p className="text-sm text-neutral-500">{t('noPreCheckin')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {bookingGuests.map((g) => (
                    <li
                      key={g.id}
                      data-testid="pre-checked-guest"
                      className="rounded bg-neutral-50 px-3 py-2 text-sm"
                    >
                      <span className="font-medium">
                        {g.lastName}, {g.firstName}
                      </span>{' '}
                      · {g.nationality} · {g.documentType} {g.documentNumber} · *{g.birthDate}
                      {(travelersByGuest.get(g.id) ?? []).length > 0 && (
                        <span className="text-neutral-600">
                          {' '}
                          + {(travelersByGuest.get(g.id) ?? [])
                            .map((c) => `${c.name} (*${c.birthDate})`)
                            .join(', ')}
                        </span>
                      )}
                      <span
                        data-testid={g.registeredAt ? 'guest-registered' : 'guest-pending'}
                        className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                          g.registeredAt
                            ? 'bg-green-100 text-green-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {g.registeredAt ? t('registered') : t('pendingConfirmation')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {pending.length > 0 && booking.status !== 'arrived' && (
                <p className="mt-2 text-xs text-neutral-500">{t('confirmHint')}</p>
              )}
            </section>
          );
        })}
        {data.bookingRows.length === 0 && (
          <p className="py-6 text-center text-neutral-500">{t('empty')}</p>
        )}
      </div>
    </div>
  );
}
