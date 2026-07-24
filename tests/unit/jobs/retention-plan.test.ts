// Task 2.7 AC: time-travel retention decisions (pure planner).
import { describe, expect, it } from 'vitest';
import type { RetentionState } from '@/jobs/processors/retention';
import { lastEntryDateISO, planRetention } from '@/jobs/processors/retention';

const guest = (over: Partial<RetentionState> = {}): RetentionState => ({
  guestId: 'g-1',
  arrivalDate: '2019-06-20',
  departureDate: '2019-06-30',
  actualDepartureDate: null,
  ...over,
});

describe('lastEntryDateISO', () => {
  it('is the latest recorded stay date', () => {
    expect(lastEntryDateISO(guest())).toBe('2019-06-30');
    expect(lastEntryDateISO(guest({ actualDepartureDate: '2019-07-02' }))).toBe('2019-07-02');
    expect(
      lastEntryDateISO(guest({ departureDate: null, actualDepartureDate: null })),
    ).toBe('2019-06-20');
    // early checkout: actual departure BEFORE planned still yields the max
    expect(lastEntryDateISO(guest({ actualDepartureDate: '2019-06-25' }))).toBe('2019-06-30');
  });
});

describe('planRetention', () => {
  it('AT: deletes strictly after 7 years from last entry', () => {
    // last entry 2019-06-30 → retained until 2026-06-30
    expect(planRetention([guest()], 'AT', '2026-06-30').deleteNow).toEqual([]);
    expect(planRetention([guest()], 'AT', '2026-07-01').deleteNow).toEqual(['g-1']);
  });

  it('CZ: deletes strictly after 6 years from last entry', () => {
    // last entry 2019-06-30 → retained until 2025-06-30
    expect(planRetention([guest()], 'CZ', '2025-06-30').deleteNow).toEqual([]);
    expect(planRetention([guest()], 'CZ', '2025-07-01').deleteNow).toEqual(['g-1']);
  });

  it('schedules a ledger entry for every guest, eligible or not', () => {
    const plan = planRetention(
      [guest(), guest({ guestId: 'g-2', departureDate: '2024-01-01' })],
      'AT',
      '2026-07-17',
    );
    expect(plan.schedule).toEqual([
      { guestId: 'g-1', deleteAfter: '2026-06-30' },
      { guestId: 'g-2', deleteAfter: '2031-01-01' },
    ]);
    expect(plan.deleteNow).toEqual(['g-1']);
  });
});
