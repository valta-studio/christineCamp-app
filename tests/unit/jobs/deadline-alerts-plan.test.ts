// Task 2.4 AC: fake-clock test for the AT T+20h missing-register-entry alert.
import { describe, expect, it } from 'vitest';
import type { AtBookingState } from '@/jobs/processors/deadline-alerts';
import { planAtAlerts } from '@/jobs/processors/deadline-alerts';

const booking = (over: Partial<AtBookingState> = {}): AtBookingState => ({
  bookingId: 'b-1',
  arrivedAt: new Date('2026-07-16T10:00:00Z'),
  hasRegisteredGuest: false,
  ...over,
});

describe('planAtAlerts', () => {
  it('stays quiet before T+20h', () => {
    expect(planAtAlerts([booking()], new Date('2026-07-17T05:59:59Z'))).toEqual([]);
  });

  it('alerts exactly from T+20h', () => {
    expect(planAtAlerts([booking()], new Date('2026-07-17T06:00:00Z'))).toEqual(['b-1']);
  });

  it('keeps alert eligibility after T+24h (still unregistered = still a problem)', () => {
    expect(planAtAlerts([booking()], new Date('2026-07-18T12:00:00Z'))).toEqual(['b-1']);
  });

  it('never alerts once a register entry exists', () => {
    expect(
      planAtAlerts([booking({ hasRegisteredGuest: true })], new Date('2026-07-18T12:00:00Z')),
    ).toEqual([]);
  });

  it('handles mixed batches', () => {
    const states = [
      booking(),
      booking({ bookingId: 'b-2', arrivedAt: new Date('2026-07-17T04:00:00Z') }),
      booking({ bookingId: 'b-3', hasRegisteredGuest: true }),
    ];
    expect(planAtAlerts(states, new Date('2026-07-17T06:00:00Z'))).toEqual(['b-1']);
  });
});
