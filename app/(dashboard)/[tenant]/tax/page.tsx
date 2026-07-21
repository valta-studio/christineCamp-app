import { asc } from 'drizzle-orm';
import { X } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { TablePagination } from '@/components/ui/pagination';
import { ResponsiveTable } from '@/components/ui/responsive-table';
import { taxRates } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { paginate } from '@/lib/pagination';
import { currencyForCountry, loadStatementInputs } from '@/lib/tax/data';
import { buildMonthlyStatement, formatAmount } from '@/lib/tax/statement';
import { formatDateISO, toDateISO } from '@/lib/time';
import { RateDetailsDialog, StatementRowDetailsDialog } from './details-dialogs';
import { DeleteRateButton, RateForm } from './rate-form';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function TaxPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ month?: string; page?: string; ratesPage?: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('tax');
  const tCommon = await getTranslations('common');
  const locale = await getLocale();
  const currency = currencyForCountry(ctx.country);

  const { month: rawMonth, page, ratesPage } = await searchParams;
  const currentMonth = toDateISO(new Date(), ctx.timezone).slice(0, 7);
  const month = rawMonth && MONTH_RE.test(rawMonth) ? rawMonth : currentMonth;
  const monthActive = month !== currentMonth;

  const { rates, statement } = await withTenant(ctx.tenantId, async (tx) => {
    const rateRows = await tx.select().from(taxRates).orderBy(asc(taxRates.validFrom));
    const inputs = await loadStatementInputs(tx, month);
    return { rates: rateRows, statement: buildMonthlyStatement(inputs.stays, inputs.rates, month) };
  });

  const canManage = roleAtLeast(ctx.role, 'manager');

  // Totals are computed over the whole month; only the displayed rows are sliced.
  const basePath = `/${tenant}/tax`;
  const ratesSlice = paginate(ratesPage, rates.length);
  const ratesRows = rates.slice(ratesSlice.offset, ratesSlice.offset + ratesSlice.pageSize);
  const statementSlice = paginate(page, statement.rows.length);
  const statementRows = statement.rows.slice(
    statementSlice.offset,
    statementSlice.offset + statementSlice.pageSize,
  );
  const pagerParams = {
    month: monthActive ? month : undefined,
    page: statementSlice.page > 1 ? String(statementSlice.page) : undefined,
    ratesPage: ratesSlice.page > 1 ? String(ratesSlice.page) : undefined,
  };

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t('title')}</h1>

      <section className="surface-card p-5">
        <h2 className="section-title mb-4">{t('rates')}</h2>
        <div className="mb-4">
          <ResponsiveTable
            variant="flat"
            minWidthClassName="lg:min-w-[680px]"
            rowTestId="tax-rate-row"
            emptyMessage={t('noRates')}
            columns={[
              { id: 'validFrom', header: t('validFrom'), card: 'title' },
              { id: 'validTo', header: t('validTo') },
              { id: 'amount', header: t('amountPerNight', { currency }), cellClassName: 'font-semibold' },
              { id: 'exemptUnderAge', header: t('exemptUnderAge') },
              { id: 'label', header: t('label') },
              ...(canManage ? [{ id: 'actions', card: 'action' as const }] : []),
            ]}
            rows={ratesRows.map((r) => ({
              id: r.id,
              cells: [
                <span key="validFrom">
                  <span className="card-title block">{formatDateISO(r.validFrom, locale)}</span>
                  <RateDetailsDialog
                    currency={currency}
                    rate={{
                      validFrom: formatDateISO(r.validFrom, locale),
                      validTo: r.validTo ? formatDateISO(r.validTo, locale) : null,
                      amount: formatAmount(r.amountCents),
                      exemptUnderAge: r.exemptUnderAge,
                      label: r.label,
                      createdAt: r.createdAt,
                    }}
                  />
                </span>,
                r.validTo ? formatDateISO(r.validTo, locale) : t('noEndDate'),
                formatAmount(r.amountCents),
                r.exemptUnderAge ?? '—',
                r.label,
                ...(canManage
                  ? [<DeleteRateButton key="delete" tenantSlug={tenant} rateId={r.id} />]
                  : []),
              ],
            }))}
          />
        </div>
        <div className="mb-4 empty:hidden">
          <TablePagination
            basePath={basePath}
            params={pagerParams}
            pageParam="ratesPage"
            slice={ratesSlice}
          />
        </div>
        {canManage && <RateForm tenantSlug={tenant} currency={currency} />}
      </section>

      <section className="table-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-4">
          <h2 className="section-title">{t('statement')}</h2>
          <span className="flex flex-wrap items-center gap-2">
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
                    href={`/${tenant}/tax`}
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
            <a
              href={`/${tenant}/tax/csv?month=${month}`}
              className="inline-flex min-h-10 items-center rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold text-neutral-700 shadow-sm transition hover:bg-camp-50 hover:text-camp-800"
            >
              {t('downloadCsv')}
            </a>
          </span>
        </div>

        <div className="max-lg:px-4">
          <ResponsiveTable
            variant="flat"
            panel={false}
            minWidthClassName="lg:min-w-[820px]"
            rowTestId="statement-row"
            emptyMessage={t('emptyStatement')}
            columns={[
              { id: 'guest', header: t('guest'), card: 'title' },
              { id: 'period', header: t('period') },
              { id: 'nights', header: t('nights') },
              { id: 'personNights', header: t('personNights') },
              { id: 'exemptNights', header: t('exemptNights') },
              { id: 'taxableNights', header: t('taxableNights') },
              {
                id: 'amount',
                header: (
                  <>
                    {t('amount')} ({currency})
                  </>
                ),
                cellClassName: 'font-semibold',
              },
            ]}
            rows={statementRows.map((row) => ({
              id: row.guestId,
              cells: [
                <span key="guest">
                  <span className="card-title block">{row.guestName}</span>
                  <StatementRowDetailsDialog
                    currency={currency}
                    row={{
                      guestName: row.guestName,
                      from: formatDateISO(row.from, locale),
                      to: formatDateISO(row.toExclusive, locale),
                      nights: row.nights,
                      personNights: row.personNights,
                      exemptPersonNights: row.exemptPersonNights,
                      taxablePersonNights: row.taxablePersonNights,
                      amount: formatAmount(row.totalCents),
                    }}
                  />
                </span>,
                <span key="period" className="whitespace-nowrap">
                  {formatDateISO(row.from, locale)} → {formatDateISO(row.toExclusive, locale)}
                </span>,
                row.nights,
                row.personNights,
                row.exemptPersonNights,
                row.taxablePersonNights,
                formatAmount(row.totalCents),
              ],
            }))}
            footer={
              statement.rows.length > 0
                ? {
                    testId: 'statement-totals',
                    cells: [
                      t('total'),
                      null,
                      statement.totals.nights,
                      statement.totals.personNights,
                      statement.totals.exemptPersonNights,
                      statement.totals.taxablePersonNights,
                      formatAmount(statement.totals.totalCents),
                    ],
                  }
                : undefined
            }
          />
        </div>
        <div className="px-5 py-4 empty:hidden">
          <TablePagination basePath={basePath} params={pagerParams} slice={statementSlice} />
        </div>
        {statement.totals.unratedPersonNights > 0 && (
          <p className="m-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {t('unratedWarning', { count: statement.totals.unratedPersonNights })}
          </p>
        )}
      </section>
    </div>
  );
}
