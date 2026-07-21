import { asc, eq } from 'drizzle-orm';
import { getLocale, getTranslations } from 'next-intl/server';
import { bookings, czPurposeCodes, tenants } from '@/db/schema';
import { CampMark } from '@/components/ui/camp-mark';
import { getNationalities } from '@/db/reference';
import { withTenant } from '@/db/with-tenant';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { parseCheckinToken } from '@/lib/checkin-token';
import { SelfCheckinWizard } from './wizard';

/**
 * Guest self-check-in entry (task 2.5). Unauthenticated by design: the token
 * in the URL is the capability. Invalid/revoked tokens get a neutral page —
 * never an indication of which tenant or booking exists.
 */
export default async function GuestCheckinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token: rawToken } = await params;
  const t = await getTranslations('guestCheckin');
  const locale = await getLocale();
  const nationalities = (await getNationalities()).map((n) => ({
    code: n.code,
    name: locale === 'de' ? n.nameDe : locale === 'cs' ? n.nameCs : n.nameEn,
  }));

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
            expiresAt: bookings.checkinTokenExpiresAt,
            tenantName: tenants.name,
            country: tenants.country,
          })
          .from(bookings)
          .innerJoin(tenants, eq(tenants.id, bookings.tenantId))
          .where(eq(bookings.checkinTokenHash, token.secretHash));
        // expired looks exactly like invalid — never hint that a booking exists
        if (!row || row.status === 'cancelled') return null;
        if (row.expiresAt !== null && row.expiresAt < new Date()) return null;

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
    <div className="mx-auto min-h-screen max-w-xl px-4 py-6 sm:py-10">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <CampMark className="size-9 rounded-lg" />
          <div className="min-w-0">
            <span className="block truncate font-display text-lg font-semibold leading-tight text-camp-950">
              {data?.tenantName ?? 'CampReg'}
            </span>
            <span className="block text-[0.62rem] font-bold uppercase tracking-[0.16em] text-neutral-400">
              CampReg
            </span>
          </div>
        </div>
        <LocaleSwitcher />
      </div>

      {data ? (
        <div className="surface-card p-5 sm:p-7">
          <SelfCheckinWizard
            token={rawToken}
            country={data.country}
            bookingLabel={data.label}
            arrivalDate={data.arrivalDate}
            departureDate={data.departureDate}
            purposeCodes={data.purposeCodes}
            nationalities={nationalities}
          />
        </div>
      ) : (
        <div data-testid="invalid-link" className="surface-card p-6 text-sm text-neutral-700">
          {t('invalidLink')}
        </div>
      )}
    </div>
  );
}
