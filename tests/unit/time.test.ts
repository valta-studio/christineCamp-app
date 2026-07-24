import { describe, expect, it } from 'vitest';

import {
  addHoursInstant,
  addMonthsToDateISO,
  addWorkingDays,
  addYearsToDateISO,
  endOfDayInTz,
  monthsBetween,
  toDateISO,
  zonedNow,
} from '@/lib/time';

describe('addWorkingDays', () => {
  const cases: {
    name: string;
    start: string;
    days: number;
    holidays: string[];
    expected: string;
  }[] = [
    {
      name: 'Monday + 3 working days, no weekend crossed',
      start: '2026-07-13',
      days: 3,
      holidays: [],
      expected: '2026-07-16',
    },
    {
      name: 'Thursday + 3 working days skips the weekend',
      start: '2026-07-16',
      days: 3,
      holidays: [],
      expected: '2026-07-21',
    },
    {
      name: 'Friday + 3 working days skips the weekend (Mon, Tue, Wed)',
      start: '2026-07-17',
      days: 3,
      holidays: [],
      expected: '2026-07-22',
    },
    {
      name: 'Thursday + 3 skipping Friday holiday lands on Wednesday',
      start: '2026-04-30',
      days: 3,
      holidays: ['2026-05-01'],
      expected: '2026-05-06',
    },
    {
      name: 'Thursday before Easter: Good Friday + Easter Monday both skipped',
      start: '2026-04-02',
      days: 3,
      holidays: ['2026-04-03', '2026-04-06'],
      expected: '2026-04-09',
    },
    {
      name: 'Christmas: Dec 24-26 holidays + weekend all skipped',
      start: '2026-12-23',
      days: 3,
      holidays: ['2026-12-24', '2026-12-25', '2026-12-26'],
      expected: '2026-12-30',
    },
    {
      name: 'zero days returns the start date unchanged',
      start: '2026-07-13',
      days: 0,
      holidays: [],
      expected: '2026-07-13',
    },
    {
      name: 'start on Saturday: day 1 is Monday',
      start: '2026-07-18',
      days: 1,
      holidays: [],
      expected: '2026-07-20',
    },
  ];

  it.each(cases)('$name', ({ start, days, holidays, expected }) => {
    expect(addWorkingDays(start, days, new Set(holidays))).toBe(expected);
  });

  it('rejects negative day counts', () => {
    expect(() => addWorkingDays('2026-07-13', -1, new Set())).toThrow(RangeError);
  });
});

describe('endOfDayInTz', () => {
  const cases: { name: string; dateISO: string; tz: string; expected: string }[] = [
    {
      name: 'Vienna spring-forward day 2026-03-29 ends at +02:00',
      dateISO: '2026-03-29',
      tz: 'Europe/Vienna',
      expected: '2026-03-29T21:59:59.999Z',
    },
    {
      name: 'Vienna day before spring-forward ends at +01:00',
      dateISO: '2026-03-28',
      tz: 'Europe/Vienna',
      expected: '2026-03-28T22:59:59.999Z',
    },
    {
      name: 'Vienna fall-back day 2026-10-25 ends at +01:00',
      dateISO: '2026-10-25',
      tz: 'Europe/Vienna',
      expected: '2026-10-25T22:59:59.999Z',
    },
    {
      name: 'Vienna day before fall-back ends at +02:00',
      dateISO: '2026-10-24',
      tz: 'Europe/Vienna',
      expected: '2026-10-24T21:59:59.999Z',
    },
    {
      name: 'Prague in summer time',
      dateISO: '2026-04-09',
      tz: 'Europe/Prague',
      expected: '2026-04-09T21:59:59.999Z',
    },
  ];

  it.each(cases)('$name', ({ dateISO, tz, expected }) => {
    expect(endOfDayInTz(dateISO, tz).toISOString()).toBe(expected);
  });
});

describe('toDateISO', () => {
  const cases: { name: string; instant: string; tz: string; expected: string }[] = [
    {
      name: '23:30 UTC is already the next calendar day in Vienna (01:30 CEST)',
      instant: '2026-07-15T23:30:00Z',
      tz: 'Europe/Vienna',
      expected: '2026-07-16',
    },
    {
      name: 'same instant in UTC stays on the same day',
      instant: '2026-07-15T23:30:00Z',
      tz: 'UTC',
      expected: '2026-07-15',
    },
    {
      name: 'shortly after UTC midnight is still the previous day in New York',
      instant: '2026-01-01T00:30:00Z',
      tz: 'America/New_York',
      expected: '2025-12-31',
    },
  ];

  it.each(cases)('$name', ({ instant, tz, expected }) => {
    expect(toDateISO(new Date(instant), tz)).toBe(expected);
  });
});

describe('zonedNow', () => {
  it('reads calendar fields in the requested timezone', () => {
    const now = new Date('2026-07-15T23:30:00Z');
    const zoned = zonedNow('Europe/Vienna', now);
    expect(zoned.getFullYear()).toBe(2026);
    expect(zoned.getMonth()).toBe(6); // July
    expect(zoned.getDate()).toBe(16);
    expect(zoned.getHours()).toBe(1);
    expect(zoned.getMinutes()).toBe(30);
    // The underlying instant is unchanged.
    expect(zoned.getTime()).toBe(now.getTime());
  });
});

describe('addHoursInstant', () => {
  it('adds elapsed hours, ignoring DST wall-clock shifts', () => {
    // Vienna springs forward during this interval; 24 elapsed hours stay 24 elapsed hours.
    const arrival = new Date('2026-03-28T20:00:00Z');
    expect(addHoursInstant(arrival, 24).toISOString()).toBe('2026-03-29T20:00:00.000Z');
  });
});

describe('addYearsToDateISO / addMonthsToDateISO', () => {
  it.each([
    ['2026-07-16', 7, '2033-07-16'],
    ['2024-02-29', 1, '2025-02-28'], // clamped in non-leap year
    ['2024-02-29', 4, '2028-02-29'], // leap year preserved
    ['2026-12-31', 6, '2032-12-31'],
  ] as const)('addYearsToDateISO(%s, %i) → %s', (start, years, expected) => {
    expect(addYearsToDateISO(start, years)).toBe(expected);
  });

  it.each([
    ['2026-01-15', 2, '2026-03-15'],
    ['2026-01-31', 1, '2026-02-28'], // clamped to month end
    ['2026-11-30', 3, '2027-02-28'], // crosses year boundary with clamping
    ['2026-03-15', -2, '2026-01-15'],
  ] as const)('addMonthsToDateISO(%s, %i) → %s', (start, months, expected) => {
    expect(addMonthsToDateISO(start, months)).toBe(expected);
  });
});

describe('monthsBetween', () => {
  it.each([
    ['2026-01-15', '2026-03-15', 2], // exact anniversary counts as a full month
    ['2026-01-15', '2026-03-14', 1], // one day short of the anniversary
    ['2026-01-15', '2026-01-20', 0],
    ['2026-01-15', '2027-01-15', 12],
    ['2026-03-15', '2026-01-15', -2],
  ] as const)('monthsBetween(%s, %s) → %i', (start, end, expected) => {
    expect(monthsBetween(start, end)).toBe(expected);
  });
});
