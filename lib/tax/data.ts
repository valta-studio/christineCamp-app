import { and, asc, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import { coTravelers, guests, taxRates } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';
import type { TaxRatePeriod } from './engine';
import type { StatementStay } from './statement';
import { monthWindow } from './statement';

/** Tenant currency follows the country (rates are stored in minor units). */
export function currencyForCountry(country: 'AT' | 'CZ'): string {
  return country === 'AT' ? 'EUR' : 'CZK';
}

/** Register stays overlapping the month + the tenant's rate periods (statement inputs). */
export async function loadStatementInputs(
  tx: TenantTx,
  month: string,
): Promise<{ stays: (StatementStay & { nationality: string })[]; rates: TaxRatePeriod[] }> {
  const { startISO, endExclusiveISO } = monthWindow(month);

  const guestRows = await tx
    .select({
      id: guests.id,
      firstName: guests.firstName,
      lastName: guests.lastName,
      birthDate: guests.birthDate,
      nationality: guests.nationality,
      arrivalDate: guests.arrivalDate,
      departureDate: guests.departureDate,
      actualDepartureDate: guests.actualDepartureDate,
    })
    .from(guests)
    .where(
      and(
        // only completed register entries: a pre-arrival self-check-in whose
        // booking never arrived (registered_at null) is not a taxable stay
        isNotNull(guests.registeredAt),
        lt(guests.arrivalDate, endExclusiveISO),
        // effective departure after month start, or still open-ended
        sql`(coalesce(${guests.actualDepartureDate}, ${guests.departureDate}) > ${startISO}
             or coalesce(${guests.actualDepartureDate}, ${guests.departureDate}) is null)`,
      ),
    )
    .orderBy(asc(guests.arrivalDate), asc(guests.lastName));

  const travelers = guestRows.length
    ? await tx
        .select({ guestId: coTravelers.guestId, birthDate: coTravelers.birthDate })
        .from(coTravelers)
        .where(
          inArray(
            coTravelers.guestId,
            guestRows.map((g) => g.id),
          ),
        )
    : [];
  const travelersByGuest = new Map<string, { birthDate: string }[]>();
  for (const t of travelers) {
    const list = travelersByGuest.get(t.guestId) ?? [];
    list.push({ birthDate: t.birthDate });
    travelersByGuest.set(t.guestId, list);
  }

  const stays: (StatementStay & { nationality: string })[] = guestRows.map((g) => ({
    guestId: g.id,
    guestName: `${g.lastName}, ${g.firstName}`,
    nationality: g.nationality,
    arrivalDate: g.arrivalDate,
    departureDate: g.actualDepartureDate ?? g.departureDate,
    persons: [{ birthDate: g.birthDate }, ...(travelersByGuest.get(g.id) ?? [])],
  }));

  const rateRows = await tx.select().from(taxRates).orderBy(asc(taxRates.validFrom));
  const rates: TaxRatePeriod[] = rateRows.map((r) => ({
    validFrom: r.validFrom,
    validTo: r.validTo,
    amountCents: r.amountCents,
    exemptUnderAge: r.exemptUnderAge,
  }));

  return { stays, rates };
}
