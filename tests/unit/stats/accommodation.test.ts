// Statistics page: accommodation-type breakdown over booking rows.
import { describe, expect, it } from 'vitest';
import { buildAccommodationBreakdown } from '@/lib/stats/accommodation';

describe('buildAccommodationBreakdown', () => {
  it('returns [] for no bookings', () => {
    expect(buildAccommodationBreakdown([])).toEqual([]);
  });

  it('counts typeless bookings in the denominator without producing rows', () => {
    const result = buildAccommodationBreakdown([['Tent'], [], [], []]);
    expect(result).toEqual([{ type: 'Tent', bookings: 1, share: 0.25 }]);
  });

  it('lets one multi-type booking increment several buckets', () => {
    const result = buildAccommodationBreakdown([['Caravan', 'Car'], ['Caravan']]);
    expect(result).toEqual([
      { type: 'Caravan', bookings: 2, share: 1 },
      { type: 'Car', bookings: 1, share: 0.5 },
    ]);
  });

  it('counts a duplicated type within one booking once', () => {
    const result = buildAccommodationBreakdown([['Tent', 'Tent']]);
    expect(result).toEqual([{ type: 'Tent', bookings: 1, share: 1 }]);
  });

  it('sorts by count descending, then alphabetically', () => {
    const result = buildAccommodationBreakdown([
      ['Van', 'Cottage'],
      ['Cottage', 'Auto'],
      ['Cottage'],
    ]);
    expect(result.map((r) => r.type)).toEqual(['Cottage', 'Auto', 'Van']);
  });

  it('computes shares against all non-cancelled bookings', () => {
    const result = buildAccommodationBreakdown([['Tent'], ['Tent'], ['Car'], []]);
    expect(result).toEqual([
      { type: 'Tent', bookings: 2, share: 0.5 },
      { type: 'Car', bookings: 1, share: 0.25 },
    ]);
  });
});
