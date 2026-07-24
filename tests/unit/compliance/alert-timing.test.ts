// Tasks 2.3/2.4: alerting clocks live in the compliance layer (Hard Rule 4).
import { describe, expect, it } from 'vitest';
import {
  AT_REGISTER_ALERT_AFTER_HOURS,
  atRegisterAlertAt,
  czEscalationDateISO,
} from '@/lib/compliance';

describe('czEscalationDateISO (T-1 working day before the 3-working-day deadline)', () => {
  const NO_HOLIDAYS: ReadonlySet<string> = new Set();

  it('is the 2nd working day after arrival (due = 3rd)', () => {
    // Mon 2026-07-13 → Tue 14 (1), Wed 15 (2 = escalation), Thu 16 (3 = due)
    expect(czEscalationDateISO('2026-07-13', NO_HOLIDAYS)).toBe('2026-07-15');
  });

  it('skips weekends', () => {
    // Fri 2026-07-17 → Mon 20 (1), Tue 21 (2 = escalation)
    expect(czEscalationDateISO('2026-07-17', NO_HOLIDAYS)).toBe('2026-07-21');
  });

  it('skips holidays', () => {
    // holiday on Tue 21 pushes the 2nd working day to Wed 22
    expect(czEscalationDateISO('2026-07-17', new Set(['2026-07-21']))).toBe('2026-07-22');
  });

  it('uses the built-in CZ calendar by default', () => {
    // Thu 2026-07-02: Fri 3 (1); Sat/Sun skip; Mon 6 = Cyril & Methodius
    // holiday; Tue 7 (2 = escalation)
    expect(czEscalationDateISO('2026-07-02')).toBe('2026-07-07');
  });
});

describe('atRegisterAlertAt (T+20h after arrival)', () => {
  it('adds 20 elapsed hours to the arrival instant', () => {
    const arrivedAt = new Date('2026-07-16T10:00:00Z');
    expect(atRegisterAlertAt(arrivedAt).toISOString()).toBe('2026-07-17T06:00:00.000Z');
    expect(AT_REGISTER_ALERT_AFTER_HOURS).toBe(20);
  });

  it('ignores DST wall-clock shifts (elapsed hours, like the 24h duty)', () => {
    // Europe/Vienna DST ends 2026-10-25 03:00 → 02:00; elapsed math is unaffected
    const arrivedAt = new Date('2026-10-24T20:00:00Z');
    expect(atRegisterAlertAt(arrivedAt).getTime() - arrivedAt.getTime()).toBe(20 * 3_600_000);
  });
});
