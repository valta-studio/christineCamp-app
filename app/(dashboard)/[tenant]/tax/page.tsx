import { asc } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { taxRates } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { currencyForCountry, loadStatementInputs } from '@/lib/tax/data';
import { buildMonthlyStatement, formatAmount } from '@/lib/tax/statement';
import { toDateISO } from '@/lib/time';
import { DeleteRateButton, RateForm } from './rate-form';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function TaxPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('tax');
  const currency = currencyForCountry(ctx.country);

  const { month: rawMonth } = await searchParams;
  const month =
    rawMonth && MONTH_RE.test(rawMonth)
      ? rawMonth
      : toDateISO(new Date(), ctx.timezone).slice(0, 7);

  const { rates, statement } = await withTenant(ctx.tenantId, async (tx) => {
    const rateRows = await tx.select().from(taxRates).orderBy(asc(taxRates.validFrom));
    const inputs = await loadStatementInputs(tx, month);
    return { rates: rateRows, statement: buildMonthlyStatement(inputs.stays, inputs.rates, month) };
  });

  const canManage = roleAtLeast(ctx.role, 'manager');

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">{t('rates')}</h2>
        <table className="mb-3 w-full max-w-3xl border-collapse text-sm">
          <thead>
            <tr className="border-b border-neutral-300 text-left">
              <th className="py-2 pr-3">{t('validFrom')}</th>
              <th className="py-2 pr-3">{t('validTo')}</th>
              <th className="py-2 pr-3">{t('amountPerNight', { currency })}</th>
              <th className="py-2 pr-3">{t('exemptUnderAge')}</th>
              <th className="py-2 pr-3">{t('label')}</th>
              {canManage && <th className="py-2 pr-3" />}
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr key={r.id} data-testid="tax-rate-row" className="border-b border-neutral-200">
                <td className="py-2 pr-3">{r.validFrom}</td>
                <td className="py-2 pr-3">{r.validTo ?? '…'}</td>
                <td className="py-2 pr-3">{formatAmount(r.amountCents)}</td>
                <td className="py-2 pr-3">{r.exemptUnderAge ?? '—'}</td>
                <td className="py-2 pr-3">{r.label}</td>
                {canManage && (
                  <td className="py-2 pr-3">
                    <DeleteRateButton tenantSlug={tenant} rateId={r.id} />
                  </td>
                )}
              </tr>
            ))}
            {rates.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 text-center text-neutral-500">
                  {t('noRates')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {canManage && <RateForm tenantSlug={tenant} currency={currency} />}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('statement')}</h2>
          <span className="flex items-center gap-2">
            <form method="get" className="flex items-center gap-2 text-sm">
              <input
                name="month"
                type="month"
                defaultValue={month}
                className="rounded border border-neutral-300 px-2 py-1.5"
              />
              <button type="submit" className="rounded bg-neutral-900 px-3 py-1.5 font-medium text-white">
                {t('show')}
              </button>
            </form>
            <a
              href={`/${tenant}/tax/csv?month=${month}`}
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100"
            >
              {t('downloadCsv')}
            </a>
          </span>
        </div>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-neutral-300 text-left">
              <th className="py-2 pr-3">{t('guest')}</th>
              <th className="py-2 pr-3">{t('period')}</th>
              <th className="py-2 pr-3">{t('nights')}</th>
              <th className="py-2 pr-3">{t('personNights')}</th>
              <th className="py-2 pr-3">{t('exemptNights')}</th>
              <th className="py-2 pr-3">{t('taxableNights')}</th>
              <th className="py-2 pr-3">
                {t('amount')} ({currency})
              </th>
            </tr>
          </thead>
          <tbody>
            {statement.rows.map((row) => (
              <tr key={row.guestId} data-testid="statement-row" className="border-b border-neutral-200">
                <td className="py-2 pr-3 font-medium">{row.guestName}</td>
                <td className="py-2 pr-3">
                  {row.from} → {row.toExclusive}
                </td>
                <td className="py-2 pr-3">{row.nights}</td>
                <td className="py-2 pr-3">{row.personNights}</td>
                <td className="py-2 pr-3">{row.exemptPersonNights}</td>
                <td className="py-2 pr-3">{row.taxablePersonNights}</td>
                <td className="py-2 pr-3">{formatAmount(row.totalCents)}</td>
              </tr>
            ))}
            {statement.rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-neutral-500">
                  {t('emptyStatement')}
                </td>
              </tr>
            )}
          </tbody>
          {statement.rows.length > 0 && (
            <tfoot>
              <tr data-testid="statement-totals" className="border-t-2 border-neutral-400 font-semibold">
                <td className="py-2 pr-3">{t('total')}</td>
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3">{statement.totals.nights}</td>
                <td className="py-2 pr-3">{statement.totals.personNights}</td>
                <td className="py-2 pr-3">{statement.totals.exemptPersonNights}</td>
                <td className="py-2 pr-3">{statement.totals.taxablePersonNights}</td>
                <td className="py-2 pr-3">{formatAmount(statement.totals.totalCents)}</td>
              </tr>
            </tfoot>
          )}
        </table>
        {statement.totals.unratedPersonNights > 0 && (
          <p className="mt-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {t('unratedWarning', { count: statement.totals.unratedPersonNights })}
          </p>
        )}
      </section>
    </div>
  );
}
