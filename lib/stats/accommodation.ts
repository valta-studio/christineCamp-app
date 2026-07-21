// Accommodation-type breakdown for the statistics page. Aggregates bookings
// (not guest-register stays, which buildMonthlyStats covers) — pure function,
// in-JS reduction like the rest of lib/stats.

export type AccommodationShare = {
  type: string;
  bookings: number;
  /** 0..1 of bookings in the month; multi-select, so shares may sum past 1. */
  share: number;
};

/**
 * rows = accommodationTypes arrays of the month's non-cancelled bookings.
 * Bookings without any type still count in the denominator ("62% of bookings
 * included a caravan"). The list stays bounded by the settings cap (50 types),
 * so no OTHER-tail fold is needed here.
 */
export function buildAccommodationBreakdown(rows: string[][]): AccommodationShare[] {
  if (rows.length === 0) return [];
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const type of new Set(row)) {
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([type, bookings]) => ({ type, bookings, share: bookings / rows.length }))
    .sort((a, b) => b.bookings - a.bookings || a.type.localeCompare(b.type));
}
