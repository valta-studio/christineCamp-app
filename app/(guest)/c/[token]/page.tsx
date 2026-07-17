import { asc, eq } from 'drizzle-orm';
import { getTranslations } from 'next-intl/server';
import { bookings, czPurposeCodes, tenants } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { parseCheckinToken } from '@/lib/checkin-token';
import { SelfCheckinWizard } from './wizard';

/**
 * Guest self-check-in entry (task 2.5). Unauthenticated by design: the token
 * in the URL is the capability. Invalid/revoked tokens get a neutral page —
 * never an indication of which tenant or booking exists.
 */
export default async function GuestCheckinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token: rawToken } = await params;
  const t = await getTranslations('guestCheckin');

  const token = parseCheckinToken(rawToken);
  const data = token
    ? await withTenant(token.tenantId, async (tx) => {
        const [row] = await tx
          .select({
            bookingId: bookings.id,
            label: bookings.label,
            arrivalDate: bookings.arrivalDate,
            departureDate: bookings.departureDate,
            status: bookings.status,
            tenantName: tenants.name,
            country: tenants.country,
          })
          .from(bookings)
          .innerJoin(tenants, eq(tenants.id, bookings.tenantId))
          .where(eq(bookings.checkinTokenHash, token.secretHash));
        if (!row || row.status === 'cancelled') return null;

        const purposeCodes =
          row.country === 'CZ'
            ? await tx
                .select({ code: czPurposeCodes.code, nameEn: czPurposeCodes.nameEn })
                .from(czPurposeCodes)
                .orderBy(asc(czPurposeCodes.code))
            : [];
        return { ...row, purposeCodes };
      })
    : null;

  return (
    <div className="mx-auto min-h-screen max-w-md px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <span className="font-bold">{data?.tenantName ?? 'CampReg'}</span>
        <LocaleSwitcher />
      </div>

      {data ? (
        <SelfCheckinWizard
          token={rawToken}
          country={data.country}
          bookingLabel={data.label}
          arrivalDate={data.arrivalDate}
          departureDate={data.departureDate}
          purposeCodes={data.purposeCodes}
        />
      ) : (
        <div data-testid="invalid-link" className="rounded border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
          {t('invalidLink')}
        </div>
      )}
    </div>
  );
}
