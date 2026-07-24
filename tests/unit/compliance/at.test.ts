import { describe, expect, it } from 'vitest';

import {
  engineFor,
  type Deadline,
  type GuestDraft,
  type RegisterEntry,
  type TenantCtx,
} from '@/lib/compliance';

const engine = engineFor('AT');
const ctx: TenantCtx = { timezone: 'Europe/Vienna' };

function validDraft(overrides: Partial<GuestDraft> = {}): GuestDraft {
  return {
    nationality: 'DEU',
    documentType: 'passport',
    documentNumber: 'C01X00T47',
    firstName: 'Anna',
    lastName: 'Muster',
    birthDate: '1990-05-04',
    gender: 'weiblich',
    homeAddress: { street: 'Hauptstr. 1', city: 'Berlin', postalCode: '10115', country: 'DEU' },
    arrivalDate: '2026-07-15',
    departureDate: '2026-07-20',
    visaNumber: null,
    purposeCode: null,
    signatureObjectKey: 'signatures/tenant-1/guest-1.png',
    coTravelers: [],
    ...overrides,
  };
}

function entry(overrides: Partial<RegisterEntry> = {}): RegisterEntry {
  return {
    arrivalAt: new Date('2026-03-28T20:00:00Z'),
    registeredAt: null,
    reportedAt: null,
    nationality: 'DEU',
    arrivalDate: '2026-03-28',
    ...overrides,
  };
}

function onlyDeadline(deadlines: Deadline[]): Deadline {
  expect(deadlines).toHaveLength(1);
  const deadline = deadlines[0];
  if (deadline === undefined) throw new Error('expected exactly one deadline');
  return deadline;
}

describe('atEngine.appliesTo', () => {
  it.each(['AUT', 'DEU', 'CZE', 'USA'])('applies to every guest (%s)', (nationality) => {
    expect(engine.appliesTo({ nationality })).toBe(true);
  });
});

describe('atEngine.deadlines — 24h register-entry clock', () => {
  it('dueAt is exactly 24 elapsed hours after arrival, across the Vienna spring-forward', () => {
    // Arrival 2026-03-28 21:00 CET; Vienna springs forward during the night.
    // 24 elapsed hours later is 2026-03-29 22:00 CEST — same instant + 24h.
    const deadline = onlyDeadline(
      engine.deadlines(entry(), { ...ctx, now: new Date('2026-03-29T00:00:00Z') }),
    );
    expect(deadline.kind).toBe('at-register-entry');
    expect(deadline.dueAt.toISOString()).toBe('2026-03-29T20:00:00.000Z');
  });

  const statusCases: { name: string; now: string; expected: Deadline['status'] }[] = [
    { name: 'more than 4h before due', now: '2026-03-29T10:00:00Z', expected: 'ok' },
    { name: 'exactly 4h before due', now: '2026-03-29T16:00:00Z', expected: 'due-soon' },
    { name: 'inside the 4h window', now: '2026-03-29T18:30:00Z', expected: 'due-soon' },
    { name: 'exactly at dueAt', now: '2026-03-29T20:00:00Z', expected: 'due-soon' },
    { name: 'past dueAt', now: '2026-03-29T20:00:00.001Z', expected: 'overdue' },
    { name: 'long past dueAt', now: '2026-04-02T09:00:00Z', expected: 'overdue' },
  ];

  it.each(statusCases)('status is $expected $name', ({ now, expected }) => {
    const deadline = onlyDeadline(engine.deadlines(entry(), { ...ctx, now: new Date(now) }));
    expect(deadline.status).toBe(expected);
    expect(deadline.doneAt).toBeNull();
  });

  it('is done once the register entry exists, even past the deadline', () => {
    const registeredAt = new Date('2026-03-30T08:00:00Z');
    const deadline = onlyDeadline(
      engine.deadlines(entry({ registeredAt }), { ...ctx, now: new Date('2026-03-31T00:00:00Z') }),
    );
    expect(deadline.status).toBe('done');
    expect(deadline.doneAt).toBe(registeredAt);
  });
});

describe('atEngine.requiredFields — Meldezettel flag', () => {
  function meldezettelFlag(draft: GuestDraft) {
    return engine.requiredFields(draft, ctx).find((f) => f.field === 'meldezettel');
  }

  it('departure exactly 2 calendar months after arrival does NOT flag', () => {
    const draft = validDraft({ arrivalDate: '2026-01-15', departureDate: '2026-03-15' });
    expect(meldezettelFlag(draft)).toBeUndefined();
  });

  it('departure 2 months + 1 day after arrival flags (non-blocking)', () => {
    const draft = validDraft({ arrivalDate: '2026-01-15', departureDate: '2026-03-16' });
    expect(meldezettelFlag(draft)).toEqual({
      field: 'meldezettel',
      required: false,
      reason: 'meldezettel-required',
    });
  });

  it('open-ended stay (no departure date) does not flag', () => {
    const draft = validDraft({ arrivalDate: '2026-01-15', departureDate: null });
    expect(meldezettelFlag(draft)).toBeUndefined();
  });

  it('signature is a required field, departure date is not (at check-in)', () => {
    const fields = engine.requiredFields(validDraft(), ctx);
    expect(fields).toContainEqual(
      expect.objectContaining({ field: 'signatureObjectKey', required: true }),
    );
    expect(fields).toContainEqual(
      expect.objectContaining({ field: 'departureDate', required: false }),
    );
  });
});

describe('atEngine.validate', () => {
  it('accepts a complete draft', () => {
    expect(engine.validate(validDraft(), ctx)).toEqual({ ok: true, value: true });
  });

  it('rejects a missing signature', () => {
    const result = engine.validate(validDraft({ signatureObjectKey: null }), ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toEqual([
      expect.objectContaining({ field: 'signatureObjectKey', code: 'required' }),
    ]);
  });

  it('rejects a missing gender', () => {
    const result = engine.validate(validDraft({ gender: null }), ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toEqual([expect.objectContaining({ field: 'gender', code: 'required' })]);
  });

  it('rejects a gender outside the six Meldegesetz options', () => {
    const draft = validDraft({ gender: 'male' as unknown as GuestDraft['gender'] });
    const result = engine.validate(draft, ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toEqual([expect.objectContaining({ field: 'gender', code: 'invalid' })]);
  });

  it('lists ALL failures, not just the first', () => {
    const draft = validDraft({
      firstName: '',
      gender: null,
      signatureObjectKey: null,
      homeAddress: { street: 'Hauptstr. 1', city: '', postalCode: '10115', country: 'DEU' },
    });
    const result = engine.validate(draft, ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const fields = result.error.map((e) => e.field);
    expect(fields).toEqual(
      expect.arrayContaining(['firstName', 'gender', 'signatureObjectKey', 'homeAddress.city']),
    );
    expect(result.error).toHaveLength(4);
  });

  it('requires name and birth date for each co-traveler row', () => {
    const draft = validDraft({ coTravelers: [{ name: 'Kind Muster', birthDate: '' }] });
    const result = engine.validate(draft, ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toEqual([
      expect.objectContaining({ field: 'coTravelers[0].birthDate', code: 'required' }),
    ]);
  });
});

describe('atEngine.retentionDate', () => {
  it('retains for 7 years from the last entry', () => {
    expect(engine.retentionDate('2026-07-16')).toBe('2033-07-16');
  });

  it('clamps Feb 29 last entries in non-leap target years', () => {
    expect(engine.retentionDate('2024-02-29')).toBe('2031-02-28');
  });
});
