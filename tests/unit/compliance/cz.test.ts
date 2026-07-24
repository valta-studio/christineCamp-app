import { describe, expect, it } from 'vitest';

import {
  CZ_HOLIDAYS_2024_2030,
  engineFor,
  type Deadline,
  type GuestDraft,
  type RegisterEntry,
  type TenantCtx,
} from '@/lib/compliance';

const engine = engineFor('CZ');
const ctx: TenantCtx = { timezone: 'Europe/Prague' };

function validDraft(overrides: Partial<GuestDraft> = {}): GuestDraft {
  return {
    nationality: 'DEU',
    documentType: 'passport',
    documentNumber: 'C01X00T47',
    firstName: 'Anna',
    lastName: 'Muster',
    birthDate: '1990-05-04',
    gender: null,
    homeAddress: { street: 'Hauptstr. 1', city: 'Berlin', postalCode: '10115', country: 'DEU' },
    arrivalDate: '2026-07-15',
    departureDate: '2026-07-20',
    visaNumber: null,
    purposeCode: '10',
    signatureObjectKey: null,
    coTravelers: [],
    ...overrides,
  };
}

function entry(overrides: Partial<RegisterEntry> = {}): RegisterEntry {
  return {
    arrivalAt: new Date('2026-07-17T14:00:00Z'),
    registeredAt: null,
    reportedAt: null,
    nationality: 'DEU',
    arrivalDate: '2026-07-17',
    ...overrides,
  };
}

function onlyDeadline(deadlines: Deadline[]): Deadline {
  expect(deadlines).toHaveLength(1);
  const deadline = deadlines[0];
  if (deadline === undefined) throw new Error('expected exactly one deadline');
  return deadline;
}

describe('czEngine.appliesTo', () => {
  it('does not apply to Czech citizens', () => {
    expect(engine.appliesTo({ nationality: 'CZE' })).toBe(false);
  });

  it.each(['DEU', 'SVK', 'UKR', 'USA'])('applies to foreign nationals (%s)', (nationality) => {
    expect(engine.appliesTo({ nationality })).toBe(true);
  });
});

describe('czEngine.deadlines — police report by end of 3rd working day after arrival', () => {
  const now = new Date('2026-07-18T09:00:00Z');

  it('returns no deadline for Czech citizens', () => {
    expect(engine.deadlines(entry({ nationality: 'CZE' }), { ...ctx, now })).toEqual([]);
  });

  const dueCases: { name: string; arrivalDate: string; now: string; expectedDueAt: string }[] = [
    {
      // Arrival day (Fri) does not count; Mon=1, Tue=2, Wed=3.
      name: 'arrival Friday → due end of Wednesday',
      arrivalDate: '2026-07-17',
      now: '2026-07-18T09:00:00Z',
      expectedDueAt: '2026-07-22T21:59:59.999Z',
    },
    {
      // Good Friday 2026-04-03 and Easter Monday 2026-04-06 are CZ holidays:
      // Fri/Sat/Sun/Mon all skipped; Tue=1, Wed=2, Thu 2026-04-09=3.
      name: 'arrival Thursday before Easter 2026 → due end of Thursday after',
      arrivalDate: '2026-04-02',
      now: '2026-04-03T09:00:00Z',
      expectedDueAt: '2026-04-09T21:59:59.999Z',
    },
    {
      // Dec 24 (Thu), 25 (Fri), 26 (Sat) are holidays, 26/27 weekend:
      // Mon 28=1, Tue 29=2, Wed 30=3. Winter time: end of day Prague = 22:59:59.999Z.
      name: 'arrival Wed 2026-12-23 → due end of Wed 2026-12-30',
      arrivalDate: '2026-12-23',
      now: '2026-12-24T09:00:00Z',
      expectedDueAt: '2026-12-30T22:59:59.999Z',
    },
  ];

  it.each(dueCases)('$name', ({ arrivalDate, now: nowISO, expectedDueAt }) => {
    // No ctx.holidays passed: the built-in CZ calendar must be used.
    const deadline = onlyDeadline(
      engine.deadlines(entry({ arrivalDate }), { ...ctx, now: new Date(nowISO) }),
    );
    expect(deadline.kind).toBe('cz-police-report');
    expect(deadline.dueAt.toISOString()).toBe(expectedDueAt);
  });

  it('honours an explicitly injected holiday calendar', () => {
    // Treat Monday 2026-07-20 as a holiday: Tue=1, Wed=2, Thu=3.
    const deadline = onlyDeadline(
      engine.deadlines(entry(), { ...ctx, holidays: new Set(['2026-07-20']), now }),
    );
    expect(deadline.dueAt.toISOString()).toBe('2026-07-23T21:59:59.999Z');
  });

  const statusCases: { name: string; now: string; expected: Deadline['status'] }[] = [
    { name: 'more than 24h before due', now: '2026-07-21T20:00:00Z', expected: 'ok' },
    { name: 'within 24h of due', now: '2026-07-21T22:00:00Z', expected: 'due-soon' },
    { name: 'on the due day', now: '2026-07-22T10:00:00Z', expected: 'due-soon' },
    { name: 'past end of the due day', now: '2026-07-22T22:00:00Z', expected: 'overdue' },
  ];

  it.each(statusCases)('status is $expected $name', ({ now: nowISO, expected }) => {
    const deadline = onlyDeadline(engine.deadlines(entry(), { ...ctx, now: new Date(nowISO) }));
    expect(deadline.status).toBe(expected);
    expect(deadline.doneAt).toBeNull();
  });

  it('is done once reported, even past the deadline', () => {
    const reportedAt = new Date('2026-07-23T08:00:00Z');
    const deadline = onlyDeadline(
      engine.deadlines(entry({ reportedAt }), { ...ctx, now: new Date('2026-07-24T00:00:00Z') }),
    );
    expect(deadline.status).toBe('done');
    expect(deadline.doneAt).toBe(reportedAt);
  });
});

describe('czEngine.requiredFields', () => {
  it('returns no requirements for Czech citizens', () => {
    expect(engine.requiredFields(validDraft({ nationality: 'CZE' }), ctx)).toEqual([]);
  });

  it('marks visa number as required only if issued', () => {
    const fields = engine.requiredFields(validDraft(), ctx);
    expect(fields).toContainEqual({ field: 'visaNumber', required: false, reason: 'if-issued' });
  });

  it('requires purpose code and both stay dates; no signature, no gender', () => {
    const fields = engine.requiredFields(validDraft(), ctx);
    expect(fields).toContainEqual(
      expect.objectContaining({ field: 'purposeCode', required: true }),
    );
    expect(fields).toContainEqual(
      expect.objectContaining({ field: 'arrivalDate', required: true }),
    );
    expect(fields).toContainEqual(
      expect.objectContaining({ field: 'departureDate', required: true }),
    );
    expect(fields.find((f) => f.field === 'signatureObjectKey')).toBeUndefined();
    expect(fields.find((f) => f.field === 'gender')).toBeUndefined();
  });
});

describe('czEngine.validate', () => {
  it('accepts a complete foreign-guest draft (visa number absent is fine)', () => {
    expect(engine.validate(validDraft({ visaNumber: null }), ctx)).toEqual({
      ok: true,
      value: true,
    });
  });

  it('accepts a Czech citizen without any of the report fields', () => {
    const draft = validDraft({ nationality: 'CZE', purposeCode: null, departureDate: null });
    expect(engine.validate(draft, ctx)).toEqual({ ok: true, value: true });
  });

  it('rejects a missing purpose code', () => {
    const result = engine.validate(validDraft({ purposeCode: null }), ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toEqual([
      expect.objectContaining({ field: 'purposeCode', code: 'required' }),
    ]);
  });

  it('rejects a missing departure date (stay end is mandatory)', () => {
    const result = engine.validate(validDraft({ departureDate: null }), ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toEqual([
      expect.objectContaining({ field: 'departureDate', code: 'required' }),
    ]);
  });

  it('lists ALL failures, not just the first', () => {
    const draft = validDraft({
      documentNumber: '',
      purposeCode: '',
      homeAddress: { street: 'Hauptstr. 1', city: 'Berlin', postalCode: '10115', country: '' },
    });
    const result = engine.validate(draft, ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.map((e) => e.field)).toEqual(
      expect.arrayContaining(['documentNumber', 'purposeCode', 'homeAddress.country']),
    );
    expect(result.error).toHaveLength(3);
  });
});

describe('czEngine.retentionDate', () => {
  it('retains for 6 years from the last entry', () => {
    expect(engine.retentionDate('2026-12-31')).toBe('2032-12-31');
  });
});

describe('CZ_HOLIDAYS_2024_2030', () => {
  it('contains 11 fixed + 2 movable holidays per year for 7 years', () => {
    expect(CZ_HOLIDAYS_2024_2030.size).toBe(91);
  });

  it.each([
    '2024-01-01', // Nový rok
    '2024-03-29', // Velký pátek
    '2025-04-21', // Velikonoční pondělí
    '2026-04-03', // Velký pátek
    '2026-04-06', // Velikonoční pondělí
    '2027-03-26', // Velký pátek
    '2028-04-17', // Velikonoční pondělí
    '2029-03-30', // Velký pátek
    '2030-04-22', // Velikonoční pondělí
    '2030-12-26', // 2. svátek vánoční
  ])('contains %s', (date) => {
    expect(CZ_HOLIDAYS_2024_2030.has(date)).toBe(true);
  });

  it('does not contain non-holidays', () => {
    expect(CZ_HOLIDAYS_2024_2030.has('2026-04-05')).toBe(false); // Easter Sunday itself
    expect(CZ_HOLIDAYS_2024_2030.has('2026-12-31')).toBe(false);
  });
});
