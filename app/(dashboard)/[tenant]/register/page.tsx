import { and, count, desc, eq, gte, ilike, lte, or } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { getCzHolidays, getNationalities, getPurposeCodes } from '@/db/reference';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { ClearAllFilters, FilterLabel } from '@/components/ui/filter-clear';
import { Input } from '@/components/ui/input';
import { TablePagination } from '@/components/ui/pagination';
import { guests, policeReports } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { engineFor } from '@/lib/compliance';
import { paginate } from '@/lib/pagination';
import type { RegisterRow } from './register-table';
import { RegisterTable } from './register-table';

type SearchParams = Promise<{ q?: string; from?: string; to?: string; page?: string }>;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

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

  const { q, from, to, page } = await searchParams;
  const t = await getTranslations('register');
  const tPrint = await getTranslations('print');
  const basePath = `/${tenant}/register`;
  const filterParams = { q, from, to };
  const engine = engineFor(ctx.country);
  const now = new Date();

  // reference data for the edit dialog selects (same source as the check-in form)
  const locale = await getLocale();
  const purposeCodes =
    ctx.country === 'CZ'
      ? (await getPurposeCodes()).map((p) => ({ code: p.code, name: p.nameEn }))
      : [];
  // seeded holiday calendar for the CZ working-day deadline clock
  const czHolidaySet = ctx.country === 'CZ' ? await getCzHolidays() : undefined;
  const holidays = czHolidaySet && czHolidaySet.size > 0 ? czHolidaySet : undefined;
  const nationalities = (await getNationalities()).map((n) => ({
    code: n.code,
    name: locale === 'de' ? n.nameDe : locale === 'cs' ? n.nameCs : n.nameEn,
  }));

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

  const { rows, slice } = await withTenant(ctx.tenantId, async (tx) => {
    const where = conditions.length ? and(...conditions) : undefined;
    const [countRow] = await tx.select({ total: count() }).from(guests).where(where);
    const slice = paginate(page, countRow?.total ?? 0);

    const rows = await tx
      .select({
        guest: guests,
        reportedAt: policeReports.reportedAt,
      })
      .from(guests)
      .leftJoin(policeReports, eq(policeReports.guestId, guests.id))
      .where(where)
      .orderBy(desc(guests.arrivalAt))
      .limit(slice.pageSize)
      .offset(slice.offset);

    return { rows, slice };
  });

  const entries: RegisterRow[] = rows.map(({ guest, reportedAt }) => ({
    id: guest.id,
    lastName: guest.lastName,
    firstName: guest.firstName,
    meldezettelRequired: Boolean(guest.meldezettelRequired),
    documentType: guest.documentType,
    documentNumber: guest.documentNumber,
    nationality: guest.nationality,
    arrivalDate: guest.arrivalDate,
    departureDate: guest.departureDate,
    actualDepartureDate: guest.actualDepartureDate,
    checkedOut: guest.checkedOutAt !== null,
    // Pre-arrival self-check-ins (registered_at null) have no running clocks:
    // arrival_at is only the wizard-submission instant, and the statutory
    // duties (AT 24h entry, CZ police report) start at the real arrival.
    pendingArrival: guest.registeredAt === null,
    deadlines:
      guest.registeredAt === null
        ? []
        : engine.deadlines(
            {
              arrivalAt: guest.arrivalAt,
              registeredAt: guest.registeredAt,
              reportedAt,
              nationality: guest.nationality,
              arrivalDate: guest.arrivalDate,
            },
            { timezone: ctx.timezone, now, holidays },
          ),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{t('title')}</h1>
        <Link
          href={`/print/${tenant}/range${from || to ? `?from=${from ?? ''}&to=${to ?? ''}` : ''}`}
          className="inline-flex min-h-10 items-center rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold text-neutral-700 shadow-sm transition hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800"
        >
          {tPrint('printAll')}
        </Link>
      </div>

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
        <Button type="submit">{t('filter')}</Button>
        <ClearAllFilters basePath={basePath} active={Boolean(q || from || to)} />
      </form>

      <RegisterTable
        rows={entries}
        tenantSlug={tenant}
        timezone={ctx.timezone}
        country={ctx.country}
        purposeCodes={purposeCodes}
        nationalities={nationalities}
      />
      <TablePagination basePath={basePath} params={filterParams} slice={slice} />
    </div>
  );
}
