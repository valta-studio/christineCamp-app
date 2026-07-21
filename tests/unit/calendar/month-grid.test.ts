// Reservation-calendar layout: grid building, bar lane assignment, occupancy.
import { describe, expect, it } from 'vitest';
import type { CalendarStay } from '@/lib/calendar/month-grid';
import { buildMonthGrid, layoutStays, occupancyByDay } from '@/lib/calendar/month-grid';
import { addDaysToDateISO, mondayIndexOfDateISO } from '@/lib/time';

type Stay = CalendarStay & { id: string };
const stay = (id: string, arrivalDate: string, departureDate: string | null): Stay => ({
  id,
  arrivalDate,
  departureDate,
});

describe('addDaysToDateISO', () => {
  it('adds and subtracts days across month/year boundaries', () => {
    expect(addDaysToDateISO('2026-07-31', 1)).toBe('2026-08-01');
    expect(addDaysToDateISO('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDaysToDateISO('2026-07-15', 0)).toBe('2026-07-15');
  });

  it('rejects non-integers and malformed dates', () => {
    expect(() => addDaysToDateISO('2026-07-15', 1.5)).toThrow(RangeError);
    expect(() => addDaysToDateISO('2026-7-15', 1)).toThrow(RangeError);
  });
});

describe('mondayIndexOfDateISO', () => {
  it('is Monday-first (Mon=0 … Sun=6)', () => {
    expect(mondayIndexOfDateISO('2026-07-20')).toBe(0); // Monday
    expect(mondayIndexOfDateISO('2026-07-26')).toBe(6); // Sunday
  });
});

describe('buildMonthGrid', () => {
  it('builds exactly 4 weeks for Feb 2027 (starts Monday, 28 days)', () => {
    const grid = buildMonthGrid('2027-02');
    expect(grid.weeks).toHaveLength(4);
    expect(grid.gridStartISO).toBe('2027-02-01');
    expect(grid.gridEndExclusiveISO).toBe('2027-03-01');
    expect(grid.weeks[0]![0]).toBe('2027-02-01');
    expect(grid.weeks[3]![6]).toBe('2027-02-28');
  });

  it('builds 6 weeks with adjacent-month padding for Aug 2026 (starts Saturday, 31 days)', () => {
    const grid = buildMonthGrid('2026-08');
    expect(grid.weeks).toHaveLength(6);
    expect(grid.gridStartISO).toBe('2026-07-27'); // Monday before Aug 1
    expect(grid.weeks[0]![5]).toBe('2026-08-01'); // Saturday
    expect(grid.weeks[5]![6]).toBe('2026-09-06');
    expect(grid.gridEndExclusiveISO).toBe('2026-09-07');
  });

  it('every week is Monday-first and 7 days long', () => {
    const grid = buildMonthGrid('2026-07');
    for (const week of grid.weeks) {
      expect(week).toHaveLength(7);
      expect(mondayIndexOfDateISO(week[0]!)).toBe(0);
    }
    expect(grid.monthStartISO).toBe('2026-07-01');
    expect(grid.monthEndExclusiveISO).toBe('2026-08-01');
  });

  it('rejects invalid months', () => {
    expect(() => buildMonthGrid('2026-13')).toThrow(RangeError);
    expect(() => buildMonthGrid('2026-7')).toThrow(RangeError);
  });
});

describe('layoutStays', () => {
  const grid = buildMonthGrid('2026-07'); // grid 2026-06-29 .. 2026-08-02

  it('renders a single-week stay as one closed segment', () => {
    const { segments } = layoutStays(grid, [stay('a', '2026-07-07', '2026-07-10')], 4);
    expect(segments).toEqual([
      {
        stay: expect.objectContaining({ id: 'a' }),
        weekIndex: 1,
        startCol: 1, // Tuesday
        span: 4, // Tue..Fri — departure day shown
        lane: 0,
        startsHere: true,
        endsHere: true,
      },
    ]);
  });

  it('splits a multi-week stay at week boundaries, keeping one lane', () => {
    const { segments } = layoutStays(grid, [stay('a', '2026-07-10', '2026-07-21')], 4);
    expect(segments).toHaveLength(3);
    expect(segments.map((s) => [s.weekIndex, s.startCol, s.span])).toEqual([
      [1, 4, 3], // Fri 10 .. Sun 12
      [2, 0, 7], // Mon 13 .. Sun 19
      [3, 0, 2], // Mon 20 .. Tue 21
    ]);
    expect(new Set(segments.map((s) => s.lane))).toEqual(new Set([0]));
    expect(segments.map((s) => s.startsHere)).toEqual([true, false, false]);
    expect(segments.map((s) => s.endsHere)).toEqual([false, false, true]);
  });

  it('renders same-day arrival/departure as a span-1 chip', () => {
    const { segments } = layoutStays(grid, [stay('a', '2026-07-15', '2026-07-15')], 4);
    expect(segments).toEqual([
      expect.objectContaining({ span: 1, startCol: 2, startsHere: true, endsHere: true }),
    ]);
  });

  it('clamps open-ended stays to the grid end with an open right edge', () => {
    const { segments } = layoutStays(grid, [stay('a', '2026-07-30', null)], 4);
    const last = segments[segments.length - 1]!;
    expect(last.endsHere).toBe(false);
    expect(last.weekIndex).toBe(grid.weeks.length - 1);
    expect(last.startCol + last.span).toBe(7); // runs to the last cell
  });

  it('clips stays starting before the grid with an open left edge', () => {
    const { segments } = layoutStays(grid, [stay('a', '2026-06-20', '2026-07-01')], 4);
    expect(segments[0]).toEqual(
      expect.objectContaining({ weekIndex: 0, startCol: 0, startsHere: false, endsHere: true }),
    );
  });

  it('skips stays entirely outside the grid', () => {
    const { segments, hiddenByDay } = layoutStays(
      grid,
      [stay('a', '2026-06-01', '2026-06-10'), stay('b', '2026-09-01', null)],
      4,
    );
    expect(segments).toEqual([]);
    expect(hiddenByDay.size).toBe(0);
  });

  it('gives overlapping stays distinct lanes and reuses lanes after checkout', () => {
    const { segments } = layoutStays(
      grid,
      [
        stay('a', '2026-07-06', '2026-07-10'),
        stay('b', '2026-07-08', '2026-07-12'), // overlaps a (display days 08..10 shared)
        stay('c', '2026-07-11', '2026-07-14'), // display overlaps b only
      ],
      4,
    );
    const laneOf = (id: string) => segments.find((s) => s.stay.id === id)!.lane;
    expect(laneOf('a')).toBe(0);
    expect(laneOf('b')).toBe(1);
    expect(laneOf('c')).toBe(0); // lane 0 free again from the 11th
  });

  it('moves stays beyond maxLanes into hiddenByDay for each visible day', () => {
    const stays = [
      stay('a', '2026-07-07', '2026-07-09'),
      stay('b', '2026-07-07', '2026-07-09'),
      stay('c', '2026-07-07', '2026-07-09'),
    ];
    const { segments, hiddenByDay } = layoutStays(grid, stays, 2);
    expect(segments.map((s) => s.stay.id).sort()).toEqual(['a', 'b']);
    expect(hiddenByDay.get('2026-07-07')?.map((s) => s.id)).toEqual(['c']);
    expect(hiddenByDay.get('2026-07-08')?.map((s) => s.id)).toEqual(['c']);
    expect(hiddenByDay.get('2026-07-09')?.map((s) => s.id)).toEqual(['c']);
    expect(hiddenByDay.get('2026-07-10')).toBeUndefined();
  });

  it('is deterministic regardless of input order', () => {
    const stays = [
      stay('b', '2026-07-08', '2026-07-12'),
      stay('a', '2026-07-06', '2026-07-10'),
      stay('c', '2026-07-06', '2026-07-20'),
    ];
    const forward = layoutStays(grid, stays, 4);
    const reversed = layoutStays(grid, [...stays].reverse(), 4);
    expect(reversed.segments).toEqual(forward.segments);
    // Same arrival: the longer stay (c) wins the lower lane.
    const laneOf = (id: string) => forward.segments.find((s) => s.stay.id === id)!.lane;
    expect(laneOf('c')).toBe(0);
    expect(laneOf('a')).toBe(1);
  });
});

describe('occupancyByDay', () => {
  const grid = buildMonthGrid('2026-07');

  it('counts arrival night but not the departure day', () => {
    const counts = occupancyByDay(grid, [stay('a', '2026-07-10', '2026-07-12')]);
    expect(counts.get('2026-07-10')).toBe(1);
    expect(counts.get('2026-07-11')).toBe(1);
    expect(counts.get('2026-07-12')).toBeUndefined();
  });

  it('contributes nothing for a same-day arrival/departure', () => {
    const counts = occupancyByDay(grid, [stay('a', '2026-07-10', '2026-07-10')]);
    expect(counts.size).toBe(0);
  });

  it('counts open-ended stays through the grid end', () => {
    const counts = occupancyByDay(grid, [stay('a', '2026-07-30', null)]);
    expect(counts.get('2026-08-02')).toBe(1); // last grid cell
    expect(counts.get('2026-08-03')).toBeUndefined(); // gridEndExclusive
  });

  it('clamps stays straddling the grid start and sums overlaps', () => {
    const counts = occupancyByDay(grid, [
      stay('a', '2026-06-01', '2026-07-02'),
      stay('b', '2026-06-29', '2026-07-05'),
    ]);
    expect(counts.get('2026-06-29')).toBe(2);
    expect(counts.get('2026-07-01')).toBe(2);
    expect(counts.get('2026-07-02')).toBe(1); // a checked out
  });
});
