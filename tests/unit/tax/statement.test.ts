// Task 2.6 AC: statement totals reconcile with the register.
import { describe, expect, it } from 'vitest';
import type { TaxRatePeriod } from '@/lib/tax/engine';
import { calculateStayTax } from '@/lib/tax/engine';
import type { StatementStay } from '@/lib/tax/statement';
import { buildMonthlyStatement, buildStatementCsv, monthWindow } from '@/lib/tax/statement';

const RATE: TaxRatePeriod = {
  validFrom: '2026-01-01',
  validTo: null,
  amountCents: 250,
  exemptUnderAge: 15,
};

const ADULT = { birthDate: '1990-05-05' };
const CHILD = { birthDate: '2018-01-01' };

// The register fixture: one stay inside July, one spanning June→July, one
// spanning July→August, one open-ended, one entirely outside the month.
const STAYS: StatementStay[] = [
  {
    guestId: 'g-inside',
    guestName: 'Inside, Anna',
    arrivalDate: '2026-07-10',
    departureDate: '2026-07-13',
    persons: [ADULT, CHILD],
  },
  {
    guestId: 'g-straddle-in',
    guestName: 'Straddle, Ben',
    arrivalDate: '2026-06-28',
    departureDate: '2026-07-03',
    persons: [ADULT],
  },
  {
    guestId: 'g-straddle-out',
    guestName: 'Straddle, Carla',
    arrivalDate: '2026-07-30',
    departureDate: '2026-08-02',
    persons: [ADULT],
  },
  {
    guestId: 'g-open',
    guestName: 'Open, Dan',
    arrivalDate: '2026-07-25',
    departureDate: null,
    persons: [ADULT],
  },
  {
    guestId: 'g-outside',
    guestName: 'Outside, Eva',
    arrivalDate: '2026-06-01',
    departureDate: '2026-06-05',
    persons: [ADULT],
  },
];

describe('monthWindow', () => {
  it('gives first-of-month to first-of-next-month', () => {
    expect(monthWindow('2026-07')).toEqual({ startISO: '2026-07-01', endExclusiveISO: '2026-08-01' });
    expect(monthWindow('2026-12')).toEqual({ startISO: '2026-12-01', endExclusiveISO: '2027-01-01' });
  });

  it('rejects malformed months', () => {
    expect(() => monthWindow('2026-13')).toThrow();
    expect(() => monthWindow('2026-7')).toThrow();
  });
});

describe('buildMonthlyStatement', () => {
  const statement = buildMonthlyStatement(STAYS, [RATE], '2026-07');

  it('clamps each stay to its nights inside the month', () => {
    const byId = new Map(statement.rows.map((r) => [r.guestId, r]));
    expect(byId.get('g-inside')?.nights).toBe(3);
    expect(byId.get('g-straddle-in')?.nights).toBe(2); // Jul 1, Jul 2
    expect(byId.get('g-straddle-out')?.nights).toBe(2); // Jul 30, Jul 31
    expect(byId.get('g-open')?.nights).toBe(7); // Jul 25 → end of month
    expect(byId.has('g-outside')).toBe(false);
  });

  it('totals reconcile with the register (independent per-stay recomputation)', () => {
    let expectedCents = 0;
    let expectedTaxable = 0;
    for (const stay of STAYS) {
      const from = stay.arrivalDate > '2026-07-01' ? stay.arrivalDate : '2026-07-01';
      const to =
        stay.departureDate && stay.departureDate < '2026-08-01' ? stay.departureDate : '2026-08-01';
      if (from >= to) continue;
      const r = calculateStayTax({ arrivalDate: from, departureDate: to, persons: stay.persons }, [RATE]);
      expectedCents += r.totalCents;
      expectedTaxable += r.taxablePersonNights;
    }
    expect(statement.totals.totalCents).toBe(expectedCents);
    expect(statement.totals.taxablePersonNights).toBe(expectedTaxable);
    // and the row sum equals the totals row
    expect(statement.rows.reduce((s, r) => s + r.totalCents, 0)).toBe(statement.totals.totalCents);
  });

  it('exempt person-nights never contribute to the amount', () => {
    const byId = new Map(statement.rows.map((r) => [r.guestId, r]));
    const inside = byId.get('g-inside')!;
    expect(inside.exemptPersonNights).toBe(3);
    expect(inside.totalCents).toBe(inside.taxablePersonNights * RATE.amountCents);
  });
});

describe('buildStatementCsv', () => {
  it('renders rows plus a reconciling TOTAL line', () => {
    const csv = buildStatementCsv(buildMonthlyStatement(STAYS, [RATE], '2026-07'), 'EUR');
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toContain('guest,from,to_exclusive,nights');
    expect(lines.at(-1)).toContain('TOTAL 2026-07 (EUR)');
    // guest with comma in name is quoted per RFC 4180
    expect(csv).toContain('"Inside, Anna"');
  });
});
