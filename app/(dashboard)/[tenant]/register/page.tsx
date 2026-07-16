import { and, desc, eq, gte, ilike, lte, or } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { guests, policeReports } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import type { Deadline } from '@/lib/compliance';
import { engineFor } from '@/lib/compliance';
import { CheckoutButton } from './checkout-button';

type SearchParams = Promise<{ q?: string; from?: string; to?: string }>;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function badgeStyle(status: Deadline['status']): string {
  switch (status) {
    case 'done':
      return 'bg-green-100 text-green-800';
    case 'ok':
      return 'bg-neutral-100 text-neutral-700';
    case 'due-soon':
      return 'bg-amber-100 text-amber-800';
    case 'overdue':
      return 'bg-red-100 text-red-800';
  }
}

export default async function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: SearchParams;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const { q, from, to } = await searchParams;
  const t = await getTranslations('register');
  const engine = engineFor(ctx.country);
  const now = new Date();

  const conditions = [
    q
      ? or(
          ilike(guests.lastName, `%${q}%`),
          ilike(guests.firstName, `%${q}%`),
          ilike(guests.documentNumber, `%${q}%`),
        )
      : undefined,
    from && ISO_DATE.test(from) ? gte(guests.arrivalDate, from) : undefined,
    to && ISO_DATE.test(to) ? lte(guests.arrivalDate, to) : undefined,
  ].filter((c) => c !== undefined);

  const rows = await withTenant(ctx.tenantId, (tx) =>
    tx
      .select({
        guest: guests,
        reportedAt: policeReports.reportedAt,
      })
      .from(guests)
      .leftJoin(policeReports, eq(policeReports.guestId, guests.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(guests.arrivalAt))
      .limit(200),
  );

  const entries = rows.map(({ guest, reportedAt }) => ({
    guest,
    deadlines: engine.deadlines(
      {
        arrivalAt: guest.arrivalAt,
        registeredAt: guest.registeredAt,
        reportedAt,
        nationality: guest.nationality,
        arrivalDate: guest.arrivalDate,
      },
      { timezone: ctx.timezone, now },
    ),
  }));

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <Link
          href={`/print/${tenant}/range${from || to ? `?from=${from ?? ''}&to=${to ?? ''}` : ''}`}
          className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100"
        >
          {t('printAll')}
        </Link>
      </div>

      <form method="get" className="mb-4 flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          {t('search')}
          <input name="q" defaultValue={q ?? ''} className="rounded border border-neutral-300 px-2 py-1.5" />
        </label>
        <label className="flex flex-col gap-1">
          {t('from')}
          <input name="from" type="date" defaultValue={from ?? ''} className="rounded border border-neutral-300 px-2 py-1.5" />
        </label>
        <label className="flex flex-col gap-1">
          {t('to')}
          <input name="to" type="date" defaultValue={to ?? ''} className="rounded border border-neutral-300 px-2 py-1.5" />
        </label>
        <button type="submit" className="rounded bg-neutral-900 px-3 py-1.5 font-medium text-white">
          {t('filter')}
        </button>
      </form>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-neutral-300 text-left">
            <th className="py-2 pr-3">{t('guest')}</th>
            <th className="py-2 pr-3">{t('document')}</th>
            <th className="py-2 pr-3">{t('nationality')}</th>
            <th className="py-2 pr-3">{t('stay')}</th>
            <th className="py-2 pr-3">{t('status')}</th>
            <th className="py-2 pr-3">{t('actions')}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ guest, deadlines }) => (
            <tr key={guest.id} data-testid="register-row" className="border-b border-neutral-200">
              <td className="py-2 pr-3 font-medium">
                {guest.lastName}, {guest.firstName}
                {guest.meldezettelRequired && (
                  <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-800">
                    {t('meldezettel')}
                  </span>
                )}
              </td>
              <td className="py-2 pr-3">
                {guest.documentType} {guest.documentNumber}
              </td>
              <td className="py-2 pr-3">{guest.nationality}</td>
              <td className="py-2 pr-3">
                {guest.arrivalDate} → {guest.actualDepartureDate ?? guest.departureDate ?? '…'}
              </td>
              <td className="py-2 pr-3">
                <span className="flex flex-wrap gap-1">
                  {deadlines.map((d) => (
                    <span
                      key={d.kind}
                      data-testid={`badge-${d.kind}`}
                      data-status={d.status}
                      className={`rounded px-1.5 py-0.5 text-xs ${badgeStyle(d.status)}`}
                    >
                      {t(`badges.${d.kind}.${d.status}`)}
                    </span>
                  ))}
                  {guest.checkedOutAt && (
                    <span className="rounded bg-neutral-200 px-1.5 py-0.5 text-xs text-neutral-700">
                      {t('checkedOut')}
                    </span>
                  )}
                </span>
              </td>
              <td className="py-2 pr-3">
                <span className="flex gap-2">
                  {!guest.checkedOutAt && (
                    <CheckoutButton tenantSlug={tenant} guestId={guest.id} timezone={ctx.timezone} />
                  )}
                  <Link
                    href={`/print/${tenant}/guest/${guest.id}`}
                    className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100"
                  >
                    {t('print')}
                  </Link>
                </span>
              </td>
            </tr>
          ))}
          {entries.length === 0 && (
            <tr>
              <td colSpan={6} className="py-6 text-center text-neutral-500">
                {t('empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
