/**
 * Monthly tourist-tax statement (task 2.6): per-stay breakdown of the nights
 * that fall inside a calendar month, plus reconciling totals. Pure over data
 * fetched from the register — the statement can always be recomputed and must
 * agree with the guest register by construction.
 */
import { buildCsvDocument } from '@/lib/export/csv';
import { addMonthsToDateISO } from '@/lib/time';
import type { StayTaxResult, TaxRatePeriod } from './engine';
import { calculateStayTax } from './engine';

export type StatementStay = {
  guestId: string;
  guestName: string;
  /** ISO date the stay begins. */
  arrivalDate: string;
  /** Effective checkout day (actual > planned), or null while open-ended. */
  departureDate: string | null;
  persons: { birthDate: string }[];
};

export type StatementRow = StayTaxResult & {
  guestId: string;
  guestName: string;
  /** Portion of the stay billed in this statement (clamped to the month). */
  from: string;
  toExclusive: string;
};

export type MonthlyStatement = {
  month: string;
  rows: StatementRow[];
  totals: StayTaxResult;
};

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** First day of the month and of the next month (exclusive end), ISO dates. */
export function monthWindow(month: string): { startISO: string; endExclusiveISO: string } {
  if (!MONTH_RE.test(month)) throw new RangeError(`Invalid month: ${month}`);
  const startISO = `${month}-01`;
  return { startISO, endExclusiveISO: addMonthsToDateISO(startISO, 1) };
}

/**
 * Builds the statement for one month. Nights outside the month belong to that
 * month's statement; open-ended stays accrue through the end of the month.
 */
export function buildMonthlyStatement(
  stays: StatementStay[],
  rates: TaxRatePeriod[],
  month: string,
): MonthlyStatement {
  const { startISO, endExclusiveISO } = monthWindow(month);

  const rows: StatementRow[] = [];
  for (const stay of stays) {
    const from = stay.arrivalDate > startISO ? stay.arrivalDate : startISO;
    const departure = stay.departureDate ?? endExclusiveISO;
    const toExclusive = departure < endExclusiveISO ? departure : endExclusiveISO;
    if (from >= toExclusive) continue; // no nights in this month

    const result = calculateStayTax(
      { arrivalDate: from, departureDate: toExclusive, persons: stay.persons },
      rates,
    );
    if (result.nights === 0) continue;
    rows.push({ guestId: stay.guestId, guestName: stay.guestName, from, toExclusive, ...result });
  }

  const totals = rows.reduce<StayTaxResult>(
    (acc, r) => ({
      nights: acc.nights + r.nights,
      personNights: acc.personNights + r.personNights,
      taxablePersonNights: acc.taxablePersonNights + r.taxablePersonNights,
      exemptPersonNights: acc.exemptPersonNights + r.exemptPersonNights,
      unratedPersonNights: acc.unratedPersonNights + r.unratedPersonNights,
      totalCents: acc.totalCents + r.totalCents,
    }),
    {
      nights: 0,
      personNights: 0,
      taxablePersonNights: 0,
      exemptPersonNights: 0,
      unratedPersonNights: 0,
      totalCents: 0,
    },
  );

  return { month, rows, totals };
}

/** Minor-unit amount formatted with 2 decimals (e.g. 1550 → '15.50'). */
export function formatAmount(cents: number): string {
  return (cents / 100).toFixed(2);
}

const CSV_HEADER = [
  'guest',
  'from',
  'to_exclusive',
  'nights',
  'person_nights',
  'exempt_person_nights',
  'unrated_person_nights',
  'taxable_person_nights',
  'amount',
] as const;

export function buildStatementCsv(statement: MonthlyStatement, currency: string): string {
  const rows = statement.rows.map((r) => [
    r.guestName,
    r.from,
    r.toExclusive,
    String(r.nights),
    String(r.personNights),
    String(r.exemptPersonNights),
    String(r.unratedPersonNights),
    String(r.taxablePersonNights),
    formatAmount(r.totalCents),
  ]);
  const t = statement.totals;
  rows.push([
    `TOTAL ${statement.month} (${currency})`,
    '',
    '',
    String(t.nights),
    String(t.personNights),
    String(t.exemptPersonNights),
    String(t.unratedPersonNights),
    String(t.taxablePersonNights),
    formatAmount(t.totalCents),
  ]);
  return buildCsvDocument(CSV_HEADER, rows);
}
