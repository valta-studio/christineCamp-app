/**
 * Monthly statistics over the guest register — pure aggregation, no DB. Nights
 * are clamped to the calendar month with the exact same semantics as the
 * tourist-tax statement (lib/tax/statement.ts), so the two always reconcile.
 */
import type { TaxRatePeriod } from '@/lib/tax/engine';
import type { StatementStay } from '@/lib/tax/statement';
import { buildMonthlyStatement, monthWindow } from '@/lib/tax/statement';
import { eachDateISO } from '@/lib/time';

export type StatsStay = StatementStay & {
  /** ISO-3166 alpha-3 of the registered guest (document holder). */
  nationality: string;
};

export type NationalityShare = {
  /** ISO alpha-3 code, or 'OTHER' for the folded tail. */
  code: string;
  /** Registered guests only — co-travelers carry no nationality. */
  guests: number;
  /** 0..1 of registered guests staying in the month. */
  share: number;
};

export type MonthlyStats = {
  month: string;
  /** Stays whose arrival date falls inside the month. */
  arrivals: { parties: number; persons: number };
  /** Parties with at least one night in the month. */
  staysInMonth: number;
  /** Party-nights clamped to the month. */
  nights: number;
  personNights: number;
  /** null when the month has no stays (render an em dash). */
  averagePartySize: number | null;
  averageStayNights: number | null;
  /** One entry per calendar day of the month, zero-filled. */
  occupancyByDay: { date: string; persons: number }[];
  peakPersons: number;
  /** Top N by registered-guest count, descending, plus a trailing OTHER bucket. */
  nationalities: NationalityShare[];
  /** Reconciles with buildMonthlyStatement totals by construction. */
  taxTotalCents: number;
  unratedPersonNights: number;
};

const DEFAULT_TOP_NATIONALITIES = 8;

export const OTHER_NATIONALITY = 'OTHER';

export function buildMonthlyStats(
  stays: StatsStay[],
  rates: TaxRatePeriod[],
  month: string,
  opts?: { topNationalities?: number },
): MonthlyStats {
  const { startISO, endExclusiveISO } = monthWindow(month);
  const topN = opts?.topNationalities ?? DEFAULT_TOP_NATIONALITIES;

  const arrivals = { parties: 0, persons: 0 };
  let staysInMonth = 0;
  let staysInMonthPersons = 0;
  let nights = 0;
  let personNights = 0;
  const personsByDay = new Map<string, number>();
  const guestsByNationality = new Map<string, number>();

  for (const stay of stays) {
    if (stay.arrivalDate >= startISO && stay.arrivalDate < endExclusiveISO) {
      arrivals.parties += 1;
      arrivals.persons += stay.persons.length;
    }

    // Clamp to the month exactly like buildMonthlyStatement: open-ended stays
    // accrue through the end of the month.
    const from = stay.arrivalDate > startISO ? stay.arrivalDate : startISO;
    const departure = stay.departureDate ?? endExclusiveISO;
    const toExclusive = departure < endExclusiveISO ? departure : endExclusiveISO;
    if (from >= toExclusive) continue; // no nights in this month

    const stayNights = eachDateISO(from, toExclusive);
    staysInMonth += 1;
    staysInMonthPersons += stay.persons.length;
    nights += stayNights.length;
    personNights += stayNights.length * stay.persons.length;
    for (const night of stayNights) {
      personsByDay.set(night, (personsByDay.get(night) ?? 0) + stay.persons.length);
    }
    guestsByNationality.set(stay.nationality, (guestsByNationality.get(stay.nationality) ?? 0) + 1);
  }

  const occupancyByDay = eachDateISO(startISO, endExclusiveISO).map((date) => ({
    date,
    persons: personsByDay.get(date) ?? 0,
  }));
  const peakPersons = occupancyByDay.reduce((max, d) => Math.max(max, d.persons), 0);

  const ranked = [...guestsByNationality.entries()]
    .map(([code, guests]) => ({ code, guests }))
    .sort((a, b) => b.guests - a.guests || a.code.localeCompare(b.code));
  const top = ranked.slice(0, topN);
  const rest = ranked.slice(topN).reduce((sum, n) => sum + n.guests, 0);
  if (rest > 0) top.push({ code: OTHER_NATIONALITY, guests: rest });
  const nationalities: NationalityShare[] = top.map((n) => ({
    ...n,
    share: staysInMonth > 0 ? n.guests / staysInMonth : 0,
  }));

  const { totals } = buildMonthlyStatement(stays, rates, month);

  return {
    month,
    arrivals,
    staysInMonth,
    nights,
    personNights,
    averagePartySize: staysInMonth > 0 ? staysInMonthPersons / staysInMonth : null,
    averageStayNights: staysInMonth > 0 ? nights / staysInMonth : null,
    occupancyByDay,
    peakPersons,
    nationalities,
    taxTotalCents: totals.totalCents,
    unratedPersonNights: totals.unratedPersonNights,
  };
}
