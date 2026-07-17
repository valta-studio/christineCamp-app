// Task 2.6 AC: unit tests over rate/exemption fixtures.
import { describe, expect, it } from 'vitest';
import type { TaxRatePeriod } from '@/lib/tax/engine';
import { calculateStayTax, rateForNight } from '@/lib/tax/engine';

const RATE_2025: TaxRatePeriod = {
  validFrom: '2025-01-01',
  validTo: '2025-12-31',
  amountCents: 200, // 2.00 per person-night
  exemptUnderAge: 15,
};
const RATE_2026: TaxRatePeriod = {
  validFrom: '2026-01-01',
  validTo: null,
  amountCents: 300, // 3.00 from 2026 onwards
  exemptUnderAge: 15,
};

const ADULT = { birthDate: '1990-05-05' };
const CHILD = { birthDate: '2015-06-01' }; // turns 11 in 2026 — exempt under 15

describe('rateForNight', () => {
  it('picks the period covering the night', () => {
    expect(rateForNight([RATE_2025, RATE_2026], '2025-12-31')).toBe(RATE_2025);
    expect(rateForNight([RATE_2025, RATE_2026], '2026-01-01')).toBe(RATE_2026);
  });

  it('returns null outside all periods', () => {
    expect(rateForNight([RATE_2025], '2024-12-31')).toBeNull();
    expect(rateForNight([RATE_2025], '2026-01-01')).toBeNull();
  });

  it('the latest validFrom wins when periods overlap (newer decree supersedes)', () => {
    const override: TaxRatePeriod = {
      validFrom: '2025-07-01',
      validTo: '2025-08-31',
      amountCents: 250,
      exemptUnderAge: 15,
    };
    expect(rateForNight([RATE_2025, override], '2025-07-15')).toBe(override);
    expect(rateForNight([RATE_2025, override], '2025-06-30')).toBe(RATE_2025);
  });
});

describe('calculateStayTax', () => {
  it('charges per taxable person-night', () => {
    // 3 nights × 2 adults × 3.00
    const result = calculateStayTax(
      { arrivalDate: '2026-07-10', departureDate: '2026-07-13', persons: [ADULT, ADULT] },
      [RATE_2026],
    );
    expect(result).toEqual({
      nights: 3,
      personNights: 6,
      taxablePersonNights: 6,
      exemptPersonNights: 0,
      unratedPersonNights: 0,
      totalCents: 1800,
    });
  });

  it('exempts children under the configured age', () => {
    const result = calculateStayTax(
      { arrivalDate: '2026-07-10', departureDate: '2026-07-12', persons: [ADULT, CHILD] },
      [RATE_2026],
    );
    expect(result.exemptPersonNights).toBe(2);
    expect(result.taxablePersonNights).toBe(2);
    expect(result.totalCents).toBe(600);
  });

  it('exemption flips on the birthday night (age evaluated per night)', () => {
    // 15th birthday on 2026-07-11: night of the 10th still exempt, from the 11th taxable
    const almostFifteen = { birthDate: '2011-07-11' };
    const result = calculateStayTax(
      { arrivalDate: '2026-07-10', departureDate: '2026-07-13', persons: [almostFifteen] },
      [RATE_2026],
    );
    expect(result.exemptPersonNights).toBe(1);
    expect(result.taxablePersonNights).toBe(2);
    expect(result.totalCents).toBe(600);
  });

  it('a rate change mid-stay bills each night at its own rate', () => {
    // New Year stay: 2 nights of 2025 @2.00 + 2 nights of 2026 @3.00
    const result = calculateStayTax(
      { arrivalDate: '2025-12-30', departureDate: '2026-01-03', persons: [ADULT] },
      [RATE_2025, RATE_2026],
    );
    expect(result.totalCents).toBe(2 * 200 + 2 * 300);
  });

  it('flags person-nights without any configured rate instead of guessing', () => {
    const result = calculateStayTax(
      { arrivalDate: '2024-12-30', departureDate: '2025-01-02', persons: [ADULT] },
      [RATE_2025],
    );
    expect(result.unratedPersonNights).toBe(2); // 30th + 31st uncovered
    expect(result.taxablePersonNights).toBe(1);
    expect(result.totalCents).toBe(200);
  });

  it('no age exemption when exemptUnderAge is null', () => {
    const flat: TaxRatePeriod = { ...RATE_2026, exemptUnderAge: null };
    const result = calculateStayTax(
      { arrivalDate: '2026-07-10', departureDate: '2026-07-11', persons: [CHILD] },
      [flat],
    );
    expect(result.taxablePersonNights).toBe(1);
  });

  it('zero-night stays (same-day or inverted) produce nothing', () => {
    const sameDay = calculateStayTax(
      { arrivalDate: '2026-07-10', departureDate: '2026-07-10', persons: [ADULT] },
      [RATE_2026],
    );
    expect(sameDay.nights).toBe(0);
    expect(sameDay.totalCents).toBe(0);
  });
});
