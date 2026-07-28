import { and, gte, lt, ne, sql } from 'drizzle-orm';
import { X } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { bookings } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { accommodationTypeLabel } from '@/lib/accommodation-types';
import { getTenantContext } from '@/lib/auth/context';
import { buildAccommodationBreakdown } from '@/lib/stats/accommodation';
import { buildMonthlyStats, OTHER_NATIONALITY } from '@/lib/stats/monthly';
import { currencyForCountry, loadStatementInputs } from '@/lib/tax/data';
import { formatAmount, monthWindow } from '@/lib/tax/statement';
import { toDateISO } from '@/lib/time';
import { OccupancyChart } from './occupancy-chart';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function StatisticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('statistics');
  const tCommon = await getTranslations('common');
  const tTypes = await getTranslations('settings.accommodationSuggestions');
  const locale = await getLocale();
  const currency = currencyForCountry(ctx.country);

  const { month: rawMonth } = await searchParams;
  const currentMonth = toDateISO(new Date(), ctx.timezone).slice(0, 7);
  const month = rawMonth && MONTH_RE.test(rawMonth) ? rawMonth : currentMonth;
  const monthActive = month !== currentMonth;
  const { startISO, endExclusiveISO } = monthWindow(month);

  const { stats, bookingMix, accommodation } = await withTenant(ctx.tenantId, async (tx) => {
    const inputs = await loadStatementInputs(tx, month);
    const accommodationRows = await tx
      .select({ accommodationTypes: bookings.accommodationTypes })
      .from(bookings)
      .where(
        and(
          gte(bookings.arrivalDate, startISO),
          lt(bookings.arrivalDate, endExclusiveISO),
          ne(bookings.status, 'cancelled'),
        ),
      );
    const [bookingMix] = await tx
      .select({
        expected: sql<number>`count(*) filter (where ${bookings.status} = 'expected')`.mapWith(
          Number,
        ),
        arrived: sql<number>`count(*) filter (where ${bookings.status} = 'arrived')`.mapWith(
          Number,
        ),
        cancelled: sql<number>`count(*) filter (where ${bookings.status} = 'cancelled')`.mapWith(
          Number,
        ),
      })
      .from(bookings)
      .where(and(gte(bookings.arrivalDate, startISO), lt(bookings.arrivalDate, endExclusiveISO)));
    return {
      stats: buildMonthlyStats(inputs.stays, inputs.rates, month),
      bookingMix: bookingMix ?? { expected: 0, arrived: 0, cancelled: 0 },
      // Localize before aggregating so a built-in type stored under two
      // language labels (e.g. "Zelt" and "Stan") folds into one row.
      accommodation: buildAccommodationBreakdown(
        accommodationRows.map((r) =>
          r.accommodationTypes.map((type) => accommodationTypeLabel(type, tTypes)),
        ),
      ),
    };
  });

  const integer = new Intl.NumberFormat(locale);
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });

  const kpis = [
    { id: 'arrivals', label: t('kpiArrivals'), value: integer.format(stats.arrivals.parties) },
    {
      id: 'arriving-persons',
      label: t('kpiArrivingPersons'),
      value: integer.format(stats.arrivals.persons),
    },
    { id: 'nights', label: t('kpiNights'), value: integer.format(stats.nights) },
    {
      id: 'person-nights',
      label: t('kpiPersonNights'),
      value: integer.format(stats.personNights),
    },
    {
      id: 'avg-party',
      label: t('kpiAvgPartySize'),
      value: stats.averagePartySize === null ? '—' : decimal.format(stats.averagePartySize),
    },
    {
      id: 'avg-stay',
      label: t('kpiAvgStay'),
      value: stats.averageStayNights === null ? '—' : decimal.format(stats.averageStayNights),
    },
    {
      id: 'tax-total',
      label: t('kpiTaxTotal', { currency }),
      value: formatAmount(stats.taxTotalCents),
    },
  ];

  const bookingCounts = [
    { id: 'expected', label: t('bookingsExpected'), value: bookingMix.expected },
    { id: 'arrived', label: t('bookingsArrived'), value: bookingMix.arrived },
    { id: 'cancelled', label: t('bookingsCancelled'), value: bookingMix.cancelled },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{t('title')}</h1>
        <form method="get" className="flex items-center gap-2 text-sm">
          <span className="relative inline-flex items-center">
            <input
              key={month}
              name="month"
              type="month"
              defaultValue={month}
              className="min-h-10 rounded-xl border border-neutral-200 bg-white px-3 py-2 shadow-sm"
            />
            {monthActive && (
              <Link
                href={`/${tenant}/statistics`}
                aria-label={tCommon('clearFilter')}
                title={tCommon('clearFilter')}
                className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
          </span>
          <button
            type="submit"
            className="min-h-10 rounded-xl bg-camp-800 px-4 py-2 font-semibold text-white shadow-sm transition hover:bg-camp-700"
          >
            {t('show')}
          </button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.id} data-testid={`stats-kpi-${kpi.id}`} className="surface-card p-4">
            <div className="text-sm text-neutral-500">{kpi.label}</div>
            <div className="mt-1 text-2xl font-semibold text-neutral-950">{kpi.value}</div>
          </div>
        ))}
      </div>

      <section className="surface-card p-5">
        <h2 className="section-title mb-4">{t('occupancyTitle')}</h2>
        {stats.staysInMonth === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">{t('monthEmpty')}</p>
        ) : (
          <OccupancyChart days={stats.occupancyByDay} />
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface-card p-5">
          <h2 className="section-title mb-4">{t('nationalitiesTitle')}</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="data-table-header-row">
                <th className="data-table-header-cell">{t('nationality')}</th>
                <th className="data-table-header-cell">{t('guests')}</th>
                <th className="data-table-header-cell w-1/2">{t('share')}</th>
              </tr>
            </thead>
            <tbody>
              {stats.nationalities.map((n) => (
                <tr key={n.code} data-testid="stats-nationality-row" className="data-table-row">
                  <td className="data-table-cell font-semibold">
                    {n.code === OTHER_NATIONALITY ? t('other') : n.code}
                  </td>
                  <td className="data-table-cell">{integer.format(n.guests)}</td>
                  <td className="data-table-cell">
                    <span className="flex items-center gap-2">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-camp-100">
                        <span
                          className="block h-full rounded-full bg-camp-600"
                          style={{ width: `${Math.round(n.share * 100)}%` }}
                        />
                      </span>
                      <span className="w-10 text-right tabular-nums text-neutral-600">
                        {percent.format(n.share)}
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
              {stats.nationalities.length === 0 && (
                <tr>
                  <td colSpan={3} className="data-table-empty">
                    {t('monthEmpty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-neutral-500">{t('nationalityNote')}</p>
        </section>

        <section className="surface-card p-5">
          <h2 className="section-title mb-4">{t('bookingsTitle')}</h2>
          <div className="grid grid-cols-3 gap-4" data-testid="stats-bookings">
            {bookingCounts.map((b) => (
              <div key={b.id} className="rounded-xl bg-neutral-50 p-4 text-center">
                <div className="text-2xl font-semibold text-neutral-950">
                  {integer.format(b.value)}
                </div>
                <div className="mt-1 text-sm text-neutral-500">{b.label}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-neutral-500">{t('bookingsNote')}</p>
        </section>

        <section className="surface-card p-5" data-testid="stats-accommodation">
          <h2 className="section-title mb-4">{t('accommodationTitle')}</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="data-table-header-row">
                <th className="data-table-header-cell">{t('accommodationType')}</th>
                <th className="data-table-header-cell">{t('accommodationBookings')}</th>
                <th className="data-table-header-cell w-1/2">{t('share')}</th>
              </tr>
            </thead>
            <tbody>
              {accommodation.map((a) => (
                <tr key={a.type} data-testid="stats-accommodation-row" className="data-table-row">
                  <td className="data-table-cell font-semibold">{a.type}</td>
                  <td className="data-table-cell">{integer.format(a.bookings)}</td>
                  <td className="data-table-cell">
                    <span className="flex items-center gap-2">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-camp-100">
                        <span
                          className="block h-full rounded-full bg-camp-600"
                          style={{ width: `${Math.round(a.share * 100)}%` }}
                        />
                      </span>
                      <span className="w-10 text-right tabular-nums text-neutral-600">
                        {percent.format(a.share)}
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
              {accommodation.length === 0 && (
                <tr>
                  <td colSpan={3} className="data-table-empty">
                    {t('accommodationEmpty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-neutral-500">{t('accommodationNote')}</p>
        </section>
      </div>

      {stats.unratedPersonNights > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {t('unratedWarning', { count: stats.unratedPersonNights })}
        </p>
      )}
    </div>
  );
}
