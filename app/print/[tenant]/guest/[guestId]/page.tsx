import { eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { GuestSheet } from '../../guest-sheet';
import { PrintButton } from '../../print-button';
import { formatPrintedAt, loadSignatureDataUrl } from '../../sheet-data';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function GuestPrintPage({
  params,
}: {
  params: Promise<{ tenant: string; guestId: string }>;
}) {
  const { tenant, guestId } = await params;
  const ctx = await getTenantContext(tenant);
  // 404 (not 403) so tenant existence never leaks to non-members
  if (!ctx) notFound();
  if (!UUID_RE.test(guestId)) notFound();

  const data = await withTenant(ctx.tenantId, async (tx) => {
    const guestRows = await tx.select().from(guests).where(eq(guests.id, guestId)).limit(1);
    const guest = guestRows[0];
    if (!guest) return null;
    const travelers = await tx
      .select()
      .from(coTravelers)
      .where(eq(coTravelers.guestId, guestId))
      .orderBy(coTravelers.birthDate);
    return { guest, travelers };
  });
  // RLS scopes the lookup to this tenant, so foreign guest ids 404 here
  if (!data) notFound();

  const t = await getTranslations('print');
  const signatureDataUrl =
    ctx.country === 'AT' ? await loadSignatureDataUrl(data.guest.signatureObjectKey) : null;

  return (
    <div>
      <div
        data-testid="print-controls"
        className="mx-auto flex max-w-3xl items-center justify-between px-6 pt-6 print:hidden"
      >
        <Link href={`/${tenant}/register`} className="text-sm text-neutral-600 hover:underline">
          {t('backToRegister')}
        </Link>
        <PrintButton label={t('print')} />
      </div>
      <GuestSheet
        guest={data.guest}
        travelers={data.travelers}
        country={ctx.country}
        tenantName={ctx.tenantName}
        printedAt={formatPrintedAt(ctx.timezone, new Date())}
        signatureDataUrl={signatureDataUrl}
      />
    </div>
  );
}
