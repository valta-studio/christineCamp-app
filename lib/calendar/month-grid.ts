/**
 * Month-grid layout for the reservation calendar: builds the Monday-first
 * week grid for a month and lays stays out as horizontal bars (one lane per
 * stay across all its weeks, split into per-week segments). Pure ISO-string
 * date math — all arithmetic delegated to lib/time helpers.
 *
 * Semantics (shared with lib/stats/monthly.ts):
 * - a stay occupies the nights `[arrivalDate, departureDate)` — the departure
 *   day is checkout, not an occupied night;
 * - the DISPLAY span of a chip is `arrivalDate..departureDate` inclusive, so
 *   the checkout day is still visible on the bar;
 * - open-ended stays (departureDate = null) clamp to the end of the grid.
 */
import { monthWindow } from '@/lib/tax/statement';
import { addDaysToDateISO, eachDateISO, mondayIndexOfDateISO } from '@/lib/time';

export type MonthGrid = {
  /** `YYYY-MM` */
  month: string;
  /** First day of the month, `YYYY-MM-01`. */
  monthStartISO: string;
  /** First day of the next month (exclusive end). */
  monthEndExclusiveISO: string;
  /** 4–6 rows of 7 ISO dates, Monday-first; includes adjacent-month days. */
  weeks: string[][];
  /** First grid cell (`weeks[0][0]`). */
  gridStartISO: string;
  /** Day after the last grid cell (exclusive end). */
  gridEndExclusiveISO: string;
};

export function buildMonthGrid(month: string): MonthGrid {
  const { startISO, endExclusiveISO } = monthWindow(month);
  const leading = mondayIndexOfDateISO(startISO);
  const daysInMonth = eachDateISO(startISO, endExclusiveISO).length;
  const cellCount = Math.ceil((leading + daysInMonth) / 7) * 7;
  const gridStartISO = addDaysToDateISO(startISO, -leading);
  const gridEndExclusiveISO = addDaysToDateISO(gridStartISO, cellCount);

  const cells = eachDateISO(gridStartISO, gridEndExclusiveISO);
  const weeks: string[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return {
    month,
    monthStartISO: startISO,
    monthEndExclusiveISO: endExclusiveISO,
    weeks,
    gridStartISO,
    gridEndExclusiveISO,
  };
}

export type CalendarStay = {
  arrivalDate: string;
  /** Checkout day, or null while open-ended. */
  departureDate: string | null;
};

export type StaySegment<T extends CalendarStay> = {
  stay: T;
  /** Row in `grid.weeks`. */
  weekIndex: number;
  /** 0–6, Monday = 0. */
  startCol: number;
  /** 1–7 columns covered within the week. */
  span: number;
  /** Vertical slot, stable across all the stay's weeks. */
  lane: number;
  /** Segment contains the arrival day (draw a closed left edge). */
  startsHere: boolean;
  /** Segment contains the departure day (closed right edge); false when clipped or open-ended. */
  endsHere: boolean;
};

/** Display days of a stay clipped to the grid; empty when nothing is visible. */
function visibleDisplayDays(grid: MonthGrid, stay: CalendarStay): string[] {
  // Display span is arrival..departure INCLUSIVE; open-ended runs to grid end.
  const endExclusive =
    stay.departureDate === null
      ? grid.gridEndExclusiveISO
      : addDaysToDateISO(stay.departureDate, 1);
  const from = stay.arrivalDate > grid.gridStartISO ? stay.arrivalDate : grid.gridStartISO;
  const toExclusive = endExclusive < grid.gridEndExclusiveISO ? endExclusive : grid.gridEndExclusiveISO;
  if (from >= toExclusive) return [];
  return eachDateISO(from, toExclusive);
}

/**
 * Clips each stay to the grid, assigns it ONE lane shared by all its weeks
 * (greedy smallest lane free on every visible display day; input order made
 * deterministic by arrival asc → longer stay first → id), and splits it into
 * per-week segments. Stays that don't fit under `maxLanes` get no segments
 * and are instead listed in `hiddenByDay` for each visible display day.
 */
export function layoutStays<T extends CalendarStay & { id: string }>(
  grid: MonthGrid,
  stays: T[],
  maxLanes: number,
): { segments: StaySegment<T>[]; hiddenByDay: Map<string, T[]> } {
  const position = new Map<string, { weekIndex: number; col: number }>();
  grid.weeks.forEach((week, weekIndex) =>
    week.forEach((day, col) => position.set(day, { weekIndex, col })),
  );

  const sortKey = (s: T) => s.departureDate ?? '9999-12-31';
  const ordered = [...stays].sort(
    (a, b) =>
      a.arrivalDate.localeCompare(b.arrivalDate) ||
      sortKey(b).localeCompare(sortKey(a)) ||
      a.id.localeCompare(b.id),
  );

  const occupied = new Map<string, Set<number>>();
  const segments: StaySegment<T>[] = [];
  const hiddenByDay = new Map<string, T[]>();

  for (const stay of ordered) {
    const days = visibleDisplayDays(grid, stay);
    if (days.length === 0) continue;

    let lane = 0;
    while (lane < maxLanes && days.some((day) => occupied.get(day)?.has(lane))) lane += 1;

    if (lane >= maxLanes) {
      for (const day of days) {
        const hidden = hiddenByDay.get(day);
        if (hidden) hidden.push(stay);
        else hiddenByDay.set(day, [stay]);
      }
      continue;
    }

    for (const day of days) {
      const lanes = occupied.get(day);
      if (lanes) lanes.add(lane);
      else occupied.set(day, new Set([lane]));
    }

    const firstDay = days[0]!;
    const lastDay = days[days.length - 1]!;
    const startsHere = firstDay === stay.arrivalDate;
    const endsHere = stay.departureDate !== null && lastDay === stay.departureDate;

    let segmentStart = 0;
    while (segmentStart < days.length) {
      const start = position.get(days[segmentStart]!)!;
      const span = Math.min(7 - start.col, days.length - segmentStart);
      const segmentEnd = segmentStart + span - 1;
      segments.push({
        stay,
        weekIndex: start.weekIndex,
        startCol: start.col,
        span,
        lane,
        startsHere: startsHere && segmentStart === 0,
        endsHere: endsHere && segmentEnd === days.length - 1,
      });
      segmentStart += span;
    }
  }

  return { segments, hiddenByDay };
}

/**
 * Stays (parties) present per night across the whole grid — counts the nights
 * `[arrivalDate, departureDate)`, open-ended stays clamped to the grid end.
 * Days with no key have zero occupancy.
 */
export function occupancyByDay(grid: MonthGrid, stays: CalendarStay[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const stay of stays) {
    const from = stay.arrivalDate > grid.gridStartISO ? stay.arrivalDate : grid.gridStartISO;
    const departure = stay.departureDate ?? grid.gridEndExclusiveISO;
    const toExclusive = departure < grid.gridEndExclusiveISO ? departure : grid.gridEndExclusiveISO;
    if (from >= toExclusive) continue;
    for (const day of eachDateISO(from, toExclusive)) {
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
  }
  return counts;
}
