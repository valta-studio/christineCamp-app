import { and, asc, eq, gte, isNull, lt, ne, or } from 'drizzle-orm';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { cn } from '@/components/ui/cn';
import { bookings } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { buildMonthGrid } from '@/lib/calendar/month-grid';
import { nationalityOptions } from '@/lib/nationality-options';
import { addMonthsToDateISO, formatDateISO, toDateISO } from '@/lib/time';
import { NewBookingDialog } from '../bookings/booking-controls';
import { type CalendarBooking, CalendarView } from './calendar-view';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const STATUS_FILTERS = ['active', 'expected', 'arrived'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

function monthHref(tenant: string, month: string, status: StatusFilter): string {
  const params = new URLSearchParams({ month });
  if (status !== 'active') params.set('status', status);
  return `/${tenant}/calendar?${params}`;
}

export default async function CalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ month?: string; status?: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('calendar');
  const tBookings = await getTranslations('bookings');
  const locale = await getLocale();
  const nationalities = await nationalityOptions(locale);

  const { month: rawMonth, status } = await searchParams;
  const currentMonth = toDateISO(new Date(), ctx.timezone).slice(0, 7);
  const month = rawMonth && MONTH_RE.test(rawMonth) ? rawMonth : currentMonth;
  const statusFilter: StatusFilter = STATUS_FILTERS.includes(status as StatusFilter)
    ? (status as StatusFilter)
    : 'active';
  const todayISO = toDateISO(new Date(), ctx.timezone);
  const grid = buildMonthGrid(month);

  const rows = await withTenant(ctx.tenantId, (tx) =>
    tx
      .select({
        id: bookings.id,
        label: bookings.label,
        reservationNumber: bookings.reservationNumber,
        status: bookings.status,
        arrivalDate: bookings.arrivalDate,
        departureDate: bookings.departureDate,
        guestName: bookings.guestName,
      })
      .from(bookings)
      .where(
        and(
          // every booking whose display span overlaps the visible grid
          lt(bookings.arrivalDate, grid.gridEndExclusiveISO),
          or(isNull(bookings.departureDate), gte(bookings.departureDate, grid.gridStartISO)),
          statusFilter === 'active'
            ? ne(bookings.status, 'cancelled')
            : eq(bookings.status, statusFilter),
        ),
      )
      .orderBy(asc(bookings.arrivalDate), asc(bookings.id)),
  );

  const calendarBookings: CalendarBooking[] = rows.map((row) => ({
    ...row,
    status: row.status === 'arrived' ? 'arrived' : 'expected',
  }));

  const prevMonth = addMonthsToDateISO(grid.monthStartISO, -1).slice(0, 7);
  const nextMonth = addMonthsToDateISO(grid.monthStartISO, 1).slice(0, 7);
  const monthLabel = formatDateISO(grid.monthStartISO, locale, {
    month: 'long',
    year: 'numeric',
  });

  const statusPills: { value: StatusFilter; label: string }[] = [
    { value: 'active', label: t('statusActive') },
    { value: 'expected', label: tBookings('statuses.expected') },
    { value: 'arrived', label: tBookings('statuses.arrived') },
  ];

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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Link
            href={monthHref(tenant, prevMonth, statusFilter)}
            aria-label={t('previousMonth')}
            className="icon-button"
            data-testid="calendar-prev-month"
          >
            <ChevronLeft aria-hidden className="size-4" />
          </Link>
          <Link
            href={monthHref(tenant, nextMonth, statusFilter)}
            aria-label={t('nextMonth')}
            className="icon-button"
            data-testid="calendar-next-month"
          >
            <ChevronRight aria-hidden className="size-4" />
          </Link>
          <h2 className="ml-2 font-display text-lg font-semibold capitalize text-neutral-950">
            {monthLabel}
          </h2>
          {month !== currentMonth && (
            <Link
              href={monthHref(tenant, currentMonth, statusFilter)}
              className="ml-2 rounded-lg px-2 py-1 text-sm font-semibold text-camp-700 transition hover:bg-camp-50"
            >
              {t('today')}
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label={tBookings('status')}>
          {statusPills.map((pill) => (
            <Link
              key={pill.value}
              href={monthHref(tenant, month, pill.value)}
              aria-current={statusFilter === pill.value ? 'true' : undefined}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-semibold transition',
                statusFilter === pill.value
                  ? 'border-camp-800 bg-camp-800 text-white'
                  : 'border-neutral-200 bg-white text-neutral-600 hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800',
              )}
            >
              {pill.label}
            </Link>
          ))}
        </div>
      </div>

      <CalendarView
        tenantSlug={tenant}
        month={month}
        todayISO={todayISO}
        bookings={calendarBookings}
        timezone={ctx.timezone}
        accommodationTypes={ctx.settings.accommodationTypes ?? []}
        nationalities={nationalities}
      />
    </div>
  );
}
