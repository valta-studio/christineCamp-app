import {
  and,
  asc,
  count,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  notExists,
  or,
} from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { ClearAllFilters, FilterLabel } from '@/components/ui/filter-clear';
import { Input } from '@/components/ui/input';
import { TablePagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { bookings, coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { nationalityOptions } from '@/lib/nationality-options';
import { paginate } from '@/lib/pagination';
import { ArrivalsTable, type ArrivalRow } from './arrivals-table';

type SearchParams = Promise<{
  q?: string;
  from?: string;
  to?: string;
  status?: string;
  page?: string;
}>;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_FILTERS = ['all', 'expected', 'pending', 'arrived'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

/**
 * Reception arrivals board (task 2.5): expected bookings with their
 * pre-checked-in guests. Confirming "Arrived" flips only the booking status;
 * each pre-checked-in entry is completed via the reception check-in, which
 * opens prefilled from the guest wizard data and sets registered_at on save.
 */
export default async function ArrivalsPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: SearchParams;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const { q, from, to, status, page } = await searchParams;
  const statusFilter: StatusFilter = STATUS_FILTERS.includes(status as StatusFilter)
    ? (status as StatusFilter)
    : 'all';
  const t = await getTranslations('arrivals');
  const tBookings = await getTranslations('bookings');
  const nationalities = await nationalityOptions(await getLocale());

  const basePath = `/${tenant}/arrivals`;
  const filterParams = {
    q,
    from,
    to,
    status: statusFilter === 'all' ? undefined : statusFilter,
  };

  const data = await withTenant(ctx.tenantId, async (tx) => {
    // Correlated subquery: any guest of this booking still awaiting confirmation.
    const unregisteredGuest = tx
      .select({ id: guests.id })
      .from(guests)
      .where(and(eq(guests.bookingId, bookings.id), isNull(guests.registeredAt)));
    const guestNameMatch = q
      ? tx
          .select({ id: guests.id })
          .from(guests)
          .where(
            and(
              eq(guests.bookingId, bookings.id),
              or(ilike(guests.lastName, `%${q}%`), ilike(guests.firstName, `%${q}%`)),
            ),
          )
      : null;

    const conditions = [
      ne(bookings.status, 'cancelled'),
      guestNameMatch ? or(ilike(bookings.label, `%${q}%`), exists(guestNameMatch)) : undefined,
      from && ISO_DATE.test(from) ? gte(bookings.arrivalDate, from) : undefined,
      to && ISO_DATE.test(to) ? lte(bookings.arrivalDate, to) : undefined,
      statusFilter === 'arrived' ? eq(bookings.status, 'arrived') : undefined,
      statusFilter === 'pending'
        ? and(ne(bookings.status, 'arrived'), exists(unregisteredGuest))
        : undefined,
      statusFilter === 'expected'
        ? and(ne(bookings.status, 'arrived'), notExists(unregisteredGuest))
        : undefined,
    ].filter((c) => c !== undefined);

    const [countRow] = await tx
      .select({ total: count() })
      .from(bookings)
      .where(and(...conditions));
    const slice = paginate(page, countRow?.total ?? 0);

    const bookingRows = await tx
      .select()
      .from(bookings)
      .where(and(...conditions))
      .orderBy(asc(bookings.arrivalDate))
      .limit(slice.pageSize)
      .offset(slice.offset);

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

    return { bookingRows, guestRows, travelerRows, slice };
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

  const rows: ArrivalRow[] = data.bookingRows.map((booking) => ({
    id: booking.id,
    label: booking.label,
    arrivalDate: booking.arrivalDate,
    departureDate: booking.departureDate,
    arrived: booking.status === 'arrived',
    arrivedAt: booking.arrivedAt?.toISOString() ?? null,
    guests: (guestsByBooking.get(booking.id) ?? []).map((guest) => ({
      id: guest.id,
      lastName: guest.lastName,
      firstName: guest.firstName,
      nationality: guest.nationality,
      documentType: guest.documentType,
      documentNumber: guest.documentNumber,
      birthDate: guest.birthDate,
      registered: guest.registeredAt !== null,
      coTravelers: (travelersByGuest.get(guest.id) ?? []).map((traveler) => ({
        name: traveler.name,
        birthDate: traveler.birthDate,
      })),
    })),
  }));

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t('title')}</h1>

      <form method="get" className="form-panel flex flex-wrap items-end gap-3 text-sm">
        <Field name="q" className="min-w-52 flex-1">
          <FilterLabel basePath={basePath} params={filterParams} clear="q" active={Boolean(q)}>
            {t('search')}
          </FilterLabel>
          <Input key={q ?? ''} defaultValue={q ?? ''} />
        </Field>
        <Field name="from">
          <FilterLabel
            basePath={basePath}
            params={filterParams}
            clear="from"
            active={Boolean(from)}
          >
            {t('from')}
          </FilterLabel>
          <DatePicker key={from ?? ''} name="from" defaultValue={from ?? ''} />
        </Field>
        <Field name="to">
          <FilterLabel basePath={basePath} params={filterParams} clear="to" active={Boolean(to)}>
            {t('to')}
          </FilterLabel>
          <DatePicker key={to ?? ''} name="to" defaultValue={to ?? ''} min={from} />
        </Field>
        <Field className="min-w-44">
          <FilterLabel
            basePath={basePath}
            params={filterParams}
            clear="status"
            active={statusFilter !== 'all'}
          >
            {tBookings('status')}
          </FilterLabel>
          <Select
            key={statusFilter}
            name="status"
            defaultValue={statusFilter}
            aria-label={tBookings('status')}
            items={[
              { value: 'all', label: t('statusAll') },
              { value: 'expected', label: tBookings('statuses.expected') },
              { value: 'pending', label: t('pendingConfirmation') },
              { value: 'arrived', label: t('arrived') },
            ]}
          />
        </Field>
        <Button type="submit">{t('filter')}</Button>
        <ClearAllFilters
          basePath={basePath}
          active={Boolean(q || from || to) || statusFilter !== 'all'}
        />
      </form>

      <ArrivalsTable
        rows={rows}
        tenantSlug={tenant}
        timezone={ctx.timezone}
        accommodationTypes={ctx.settings.accommodationTypes ?? []}
        nationalities={nationalities}
      />
      <TablePagination basePath={basePath} params={filterParams} slice={data.slice} />
    </div>
  );
}
