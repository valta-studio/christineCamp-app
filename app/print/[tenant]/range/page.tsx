import { and, asc, gte, inArray, lte } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { GuestSheet } from '../guest-sheet';
import { PrintButton } from '../print-button';
import { formatPrintedAt, loadSignatureDataUrl } from '../sheet-data';

type CoTraveler = typeof coTravelers.$inferSelect;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function RangePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  // 404 (not 403) so tenant existence never leaks to non-members
  if (!ctx) notFound();

  const { from, to } = await searchParams;
  const conditions = [
    from && ISO_DATE.test(from) ? gte(guests.arrivalDate, from) : undefined,
    to && ISO_DATE.test(to) ? lte(guests.arrivalDate, to) : undefined,
  ].filter((c) => c !== undefined);

  const data = await withTenant(ctx.tenantId, async (tx) => {
    const guestRows = await tx
      .select()
      .from(guests)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(guests.arrivalDate), asc(guests.lastName))
      .limit(500);
    const ids = guestRows.map((g) => g.id);
    const travelerRows = ids.length
      ? await tx.select().from(coTravelers).where(inArray(coTravelers.guestId, ids))
      : [];
    return { guestRows, travelerRows };
  });

  const travelersByGuest = new Map<string, CoTraveler[]>();
  for (const traveler of data.travelerRows) {
    const list = travelersByGuest.get(traveler.guestId) ?? [];
    list.push(traveler);
    travelersByGuest.set(traveler.guestId, list);
  }

  const sheets = await Promise.all(
    data.guestRows.map(async (guest) => ({
      guest,
      signatureDataUrl:
        ctx.country === 'AT' ? await loadSignatureDataUrl(guest.signatureObjectKey) : null,
    })),
  );

  const t = await getTranslations('print');
  const printedAt = formatPrintedAt(ctx.timezone, new Date());

  return (
    <div>
      <div
        data-testid="print-controls"
        className="mx-auto flex max-w-3xl items-center justify-between px-6 pt-6 print:hidden"
      >
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-bold">{t('printAll')}</h1>
          <Link href={`/${tenant}/register`} className="text-sm text-neutral-600 hover:underline">
            {t('backToRegister')}
          </Link>
        </div>
        <PrintButton label={t('print')} />
      </div>
      {sheets.map(({ guest, signatureDataUrl }) => (
        <GuestSheet
          key={guest.id}
          guest={guest}
          travelers={travelersByGuest.get(guest.id) ?? []}
          country={ctx.country}
          tenantName={ctx.tenantName}
          printedAt={printedAt}
          signatureDataUrl={signatureDataUrl}
        />
      ))}
    </div>
  );
}
