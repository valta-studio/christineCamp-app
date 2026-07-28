import { and, count, desc, eq, gte, ilike, isNull, lte, or, sql } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { ClearAllFilters, FilterLabel } from '@/components/ui/filter-clear';
import { Input } from '@/components/ui/input';
import { TablePagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { bookings, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { nationalityOptions } from '@/lib/nationality-options';
import { paginate } from '@/lib/pagination';
import { toDateISO } from '@/lib/time';
import { NewBookingDialog } from './booking-controls';
import { BookingsTable, type BookingRow } from './bookings-table';

type SearchParams = Promise<{
  q?: string;
  from?: string;
  to?: string;
  status?: string;
  page?: string;
}>;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_FILTERS = ['all', 'expected', 'arrived', 'cancelled'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

export default async function BookingsPage({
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
  const t = await getTranslations('bookings');
  const nationalities = await nationalityOptions(await getLocale());

  const basePath = `/${tenant}/bookings`;
  const filterParams = {
    q,
    from,
    to,
    status: statusFilter === 'all' ? undefined : statusFilter,
  };

  const { rows, slice } = await withTenant(ctx.tenantId, async (tx) => {
    const conditions = [
      q
        ? or(
            ilike(bookings.reservationNumber, `%${q}%`),
            ilike(bookings.label, `%${q}%`),
            ilike(bookings.guestName, `%${q}%`),
            ilike(bookings.guestEmail, `%${q}%`),
          )
        : undefined,
      from && ISO_DATE.test(from) ? gte(bookings.arrivalDate, from) : undefined,
      to && ISO_DATE.test(to) ? lte(bookings.arrivalDate, to) : undefined,
      statusFilter !== 'all' ? eq(bookings.status, statusFilter) : undefined,
    ].filter((c) => c !== undefined);

    const [countRow] = await tx
      .select({ total: count() })
      .from(bookings)
      .where(and(...conditions));
    const slice = paginate(page, countRow?.total ?? 0);

    const rows = await tx
      .select({
        booking: bookings,
        pendingGuests:
          sql<number>`count(${guests.id}) filter (where ${isNull(guests.registeredAt)})`.mapWith(
            Number,
          ),
        totalGuests: sql<number>`count(${guests.id})`.mapWith(Number),
      })
      .from(bookings)
      .leftJoin(guests, eq(guests.bookingId, bookings.id))
      .where(and(...conditions))
      .groupBy(bookings.id)
      .orderBy(desc(bookings.arrivalDate))
      .limit(slice.pageSize)
      .offset(slice.offset);

    return { rows, slice };
  });

  const tableRows: BookingRow[] = rows.map(({ booking, pendingGuests, totalGuests }) => ({
    id: booking.id,
    reservationNumber: booking.reservationNumber,
    label: booking.label,
    guestEmail: booking.guestEmail,
    arrivalDate: booking.arrivalDate,
    departureDate: booking.departureDate,
    status: booking.status,
    pendingGuests,
    totalGuests,
    hasLink: booking.checkinTokenHash !== null,
    sentDate: booking.checkinLinkSentAt ? toDateISO(booking.checkinLinkSentAt, ctx.timezone) : null,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{t('title')}</h1>
        <NewBookingDialog
          tenantSlug={tenant}
          accommodationTypes={ctx.settings.accommodationTypes ?? []}
          nationalities={nationalities}
        />
      </div>

      <form method="get" className="form-panel flex flex-wrap items-end gap-3 text-sm">
        <Field name="q" className="min-w-52 flex-1">
          <FilterLabel basePath={basePath} params={filterParams} clear="q" active={Boolean(q)}>
            {t('search')}
          </FilterLabel>
          <Input key={q ?? ''} defaultValue={q ?? ''} />
        </Field>
        <Field>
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
        <Field>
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
            {t('status')}
          </FilterLabel>
          <Select
            key={statusFilter}
            name="status"
            defaultValue={statusFilter}
            aria-label={t('status')}
            items={[
              { value: 'all', label: t('statusAll') },
              { value: 'expected', label: t('statuses.expected') },
              { value: 'arrived', label: t('statuses.arrived') },
              { value: 'cancelled', label: t('statuses.cancelled') },
            ]}
          />
        </Field>
        <Button type="submit">{t('filter')}</Button>
        <ClearAllFilters
          basePath={basePath}
          active={Boolean(q || from || to) || statusFilter !== 'all'}
        />
      </form>

      <BookingsTable
        rows={tableRows}
        tenantSlug={tenant}
        timezone={ctx.timezone}
        accommodationTypes={ctx.settings.accommodationTypes ?? []}
        nationalities={nationalities}
      />
      <TablePagination basePath={basePath} params={filterParams} slice={slice} />
    </div>
  );
}
