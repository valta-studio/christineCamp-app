// Task 2.3 AC: time-travel tests (fake clock) prove enqueue + escalation timing.
import { describe, expect, it } from 'vitest';
import type { CzGuestReportState } from '@/jobs/processors/report-dispatch';
import { planCzDispatch } from '@/jobs/processors/report-dispatch';

const TZ = 'Europe/Prague';
const NO_HOLIDAYS: ReadonlySet<string> = new Set();

// Arrival Fri 2026-07-17 → working days Mon 20 (1), Tue 21 (2 = escalation),
// Wed 22 (3 = due end-of-day).
const guest = (over: Partial<CzGuestReportState> = {}): CzGuestReportState => ({
  guestId: 'g-1',
  nationality: 'DEU',
  arrivalDate: '2026-07-17',
  reported: false,
  ...over,
});

const at = (iso: string) => new Date(iso);

describe('planCzDispatch', () => {
  it('enqueues submission immediately after arrival, well before the deadline', () => {
    const plan = planCzDispatch([guest()], { now: at('2026-07-17T14:00:00Z'), timezone: TZ, holidays: NO_HOLIDAYS });
    expect(plan.submit).toEqual([{ guestId: 'g-1', arrivalDate: '2026-07-17' }]);
    expect(plan.escalate).toEqual([]);
  });

  it('does not escalate before T-1 working day (Mon 20th)', () => {
    const plan = planCzDispatch([guest()], { now: at('2026-07-20T20:00:00Z'), timezone: TZ, holidays: NO_HOLIDAYS });
    expect(plan.escalate).toEqual([]);
  });

  it('escalates from the start of T-1 working day (Tue 21st, local time)', () => {
    // 2026-07-20T22:30Z is already Tue 21st 00:30 in Prague (CEST = UTC+2)
    const plan = planCzDispatch([guest()], { now: at('2026-07-20T22:30:00Z'), timezone: TZ, holidays: NO_HOLIDAYS });
    expect(plan.escalate).toEqual([
      { guestId: 'g-1', arrivalDate: '2026-07-17', dueDateISO: '2026-07-22' },
    ]);
  });

  it('keeps escalating once overdue', () => {
    const plan = planCzDispatch([guest()], { now: at('2026-07-24T09:00:00Z'), timezone: TZ, holidays: NO_HOLIDAYS });
    expect(plan.escalate).toHaveLength(1);
  });

  it('a holiday on the escalation day shifts both escalation and due date', () => {
    const holidays = new Set(['2026-07-21']);
    // Tue 21 is a holiday → escalation Wed 22, due Thu 23
    const before = planCzDispatch([guest()], { now: at('2026-07-21T10:00:00Z'), timezone: TZ, holidays });
    expect(before.escalate).toEqual([]);
    const on = planCzDispatch([guest()], { now: at('2026-07-22T10:00:00Z'), timezone: TZ, holidays });
    expect(on.escalate).toEqual([
      { guestId: 'g-1', arrivalDate: '2026-07-17', dueDateISO: '2026-07-23' },
    ]);
  });

  it('ignores already-reported guests entirely', () => {
    const plan = planCzDispatch([guest({ reported: true })], { now: at('2026-07-22T10:00:00Z'), timezone: TZ, holidays: NO_HOLIDAYS });
    expect(plan.submit).toEqual([]);
    expect(plan.escalate).toEqual([]);
  });

  it('ignores Czech citizens (no reporting duty)', () => {
    const plan = planCzDispatch([guest({ nationality: 'CZE' })], { now: at('2026-07-22T10:00:00Z'), timezone: TZ, holidays: NO_HOLIDAYS });
    expect(plan.submit).toEqual([]);
    expect(plan.escalate).toEqual([]);
  });
});
