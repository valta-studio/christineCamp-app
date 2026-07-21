// Statistics page: monthly aggregation must reconcile with the tax statement.
import { describe, expect, it } from 'vitest';
import type { StatsStay } from '@/lib/stats/monthly';
import { buildMonthlyStats, OTHER_NATIONALITY } from '@/lib/stats/monthly';
import type { TaxRatePeriod } from '@/lib/tax/engine';
import { buildMonthlyStatement } from '@/lib/tax/statement';

const RATE: TaxRatePeriod = {
  validFrom: '2026-01-01',
  validTo: null,
  amountCents: 250,
  exemptUnderAge: 15,
};

const ADULT = { birthDate: '1990-05-05' };
const CHILD = { birthDate: '2018-01-01' };

// Same register fixture shape as the statement tests: one stay inside July,
// one spanning June→July, one spanning July→August, one open-ended, one
// entirely outside the month.
const STAYS: StatsStay[] = [
  {
    guestId: 'g-inside',
    guestName: 'Inside, Anna',
    nationality: 'AUT',
    arrivalDate: '2026-07-10',
    departureDate: '2026-07-13',
    persons: [ADULT, CHILD],
  },
  {
    guestId: 'g-straddle-in',
    guestName: 'Straddle, Ben',
    nationality: 'DEU',
    arrivalDate: '2026-06-28',
    departureDate: '2026-07-03',
    persons: [ADULT],
  },
  {
    guestId: 'g-straddle-out',
    guestName: 'Straddle, Carla',
    nationality: 'CZE',
    arrivalDate: '2026-07-30',
    departureDate: '2026-08-02',
    persons: [ADULT],
  },
  {
    guestId: 'g-open',
    guestName: 'Open, Dan',
    nationality: 'DEU',
    arrivalDate: '2026-07-25',
    departureDate: null,
    persons: [ADULT],
  },
  {
    guestId: 'g-outside',
    guestName: 'Outside, Eva',
    nationality: 'NLD',
    arrivalDate: '2026-06-01',
    departureDate: '2026-06-05',
    persons: [ADULT],
  },
];

describe('buildMonthlyStats', () => {
  const stats = buildMonthlyStats(STAYS, [RATE], '2026-07');

  it('counts arrivals only for stays beginning inside the month', () => {
    // g-inside, g-straddle-out, g-open arrive in July; g-straddle-in arrived in June.
    expect(stats.arrivals).toEqual({ parties: 3, persons: 4 });
    expect(stats.staysInMonth).toBe(4);
  });

  it('clamps nights and person-nights to the month like the tax statement', () => {
    expect(stats.nights).toBe(3 + 2 + 2 + 7);
    expect(stats.personNights).toBe(6 + 2 + 2 + 7);
  });

  it('computes averages over the parties staying in the month', () => {
    expect(stats.averagePartySize).toBeCloseTo(5 / 4);
    expect(stats.averageStayNights).toBeCloseTo(14 / 4);
  });

  it('zero-fills occupancy for every day of the month', () => {
    expect(stats.occupancyByDay).toHaveLength(31);
    expect(stats.occupancyByDay[0]).toEqual({ date: '2026-07-01', persons: 1 });
    const byDate = new Map(stats.occupancyByDay.map((d) => [d.date, d.persons]));
    expect(byDate.get('2026-07-05')).toBe(0); // gap between stays
    expect(byDate.get('2026-07-11')).toBe(2); // g-inside party of two
    expect(byDate.get('2026-07-30')).toBe(2); // g-open + g-straddle-out
    expect(byDate.get('2026-07-31')).toBe(2);
    expect(stats.peakPersons).toBe(2);
  });

  it('ranks nationalities of registered guests staying in the month', () => {
    expect(stats.nationalities).toEqual([
      { code: 'DEU', guests: 2, share: 0.5 },
      { code: 'AUT', guests: 1, share: 0.25 },
      { code: 'CZE', guests: 1, share: 0.25 },
    ]);
  });

  it('folds nationalities beyond the top N into OTHER', () => {
    const folded = buildMonthlyStats(STAYS, [RATE], '2026-07', { topNationalities: 1 });
    expect(folded.nationalities).toEqual([
      { code: 'DEU', guests: 2, share: 0.5 },
      { code: OTHER_NATIONALITY, guests: 2, share: 0.5 },
    ]);
  });

  it('tax total reconciles with the monthly statement by construction', () => {
    const { totals } = buildMonthlyStatement(STAYS, [RATE], '2026-07');
    expect(stats.taxTotalCents).toBe(totals.totalCents);
    expect(stats.unratedPersonNights).toBe(totals.unratedPersonNights);
  });

  it('flags unrated person-nights when no rate covers the month', () => {
    const unrated = buildMonthlyStats(STAYS, [], '2026-07');
    expect(unrated.taxTotalCents).toBe(0);
    expect(unrated.unratedPersonNights).toBe(unrated.personNights);
  });

  it('returns null averages and a zero-filled chart for an empty month', () => {
    const empty = buildMonthlyStats(STAYS, [RATE], '2026-05');
    expect(empty.arrivals).toEqual({ parties: 0, persons: 0 });
    expect(empty.staysInMonth).toBe(0);
    expect(empty.averagePartySize).toBeNull();
    expect(empty.averageStayNights).toBeNull();
    expect(empty.occupancyByDay).toHaveLength(31);
    expect(empty.occupancyByDay.every((d) => d.persons === 0)).toBe(true);
    expect(empty.peakPersons).toBe(0);
    expect(empty.nationalities).toEqual([]);
    expect(empty.taxTotalCents).toBe(0);
  });

  it('lets open-ended stays accrue into future months (same semantics as tax)', () => {
    const august = buildMonthlyStats(STAYS, [RATE], '2026-08');
    const byDate = new Map(august.occupancyByDay.map((d) => [d.date, d.persons]));
    expect(byDate.get('2026-08-01')).toBe(2); // g-open + last night of g-straddle-out
    expect(byDate.get('2026-08-15')).toBe(1); // g-open only
  });

  it('rejects malformed months', () => {
    expect(() => buildMonthlyStats(STAYS, [RATE], '2026-7')).toThrow();
  });
});
