/**
 * Zone-aware date/time helpers — the ONLY module in the codebase that may do
 * timezone math (CLAUDE.md convention). Everything else (compliance engines,
 * jobs, UI) consumes these helpers and never does `new Date()` arithmetic inline.
 *
 * Two kinds of values flow through here:
 * - **instants** (`Date`) for events — stored as `timestamptz`;
 * - **calendar dates** (`'YYYY-MM-DD'` strings) for stay dates — stored as `date`.
 *   Calendar-date math (working days, retention years) is timezone-free by design.
 */
import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';

export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;

type DateParts = { year: number; month: number; day: number };

/** Parses a strict `YYYY-MM-DD` string into numeric parts; rejects malformed/impossible dates. */
function parseDateISO(dateISO: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO);
  const y = match?.[1];
  const m = match?.[2];
  const d = match?.[3];
  if (y === undefined || m === undefined || d === undefined) {
    throw new RangeError(`Invalid ISO date: ${dateISO}`);
  }
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const roundtrip = new Date(Date.UTC(year, month - 1, day));
  if (roundtrip.getUTCMonth() !== month - 1 || roundtrip.getUTCDate() !== day) {
    throw new RangeError(`Impossible calendar date: ${dateISO}`);
  }
  return { year, month, day };
}

/** Formats numeric parts back to `YYYY-MM-DD`. */
function formatDateParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Number of days in the given month (1–12). */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Returns the injected `now` instant as a TZDate whose calendar getters
 * (getHours, getDate, …) read in the given IANA timezone.
 */
export function zonedNow(tz: string, now: Date): TZDate {
  return new TZDate(now.getTime(), tz);
}

/**
 * Adds hours to an instant — pure millisecond math, deliberately ignoring DST.
 * "Within 24 hours of arrival" (AT MeldeG) means 24 elapsed hours, not
 * "same wall-clock time tomorrow".
 */
export function addHoursInstant(instant: Date, hours: number): Date {
  return new Date(instant.getTime() + hours * MS_PER_HOUR);
}

/** Formats an instant as the `YYYY-MM-DD` calendar date it falls on in the given timezone. */
export function toDateISO(instant: Date, tz: string): string {
  return format(new TZDate(instant.getTime(), tz), 'yyyy-MM-dd');
}

/**
 * Locale-aware DISPLAY formatting for a calendar-date string (`YYYY-MM-DD`).
 * Formatted in UTC on purpose: a stay/birth date is a wall-calendar value, not
 * an instant, so the shown day must never shift with the runtime timezone.
 * For event instants (`timestamptz` / `Date`) use next-intl's `format.dateTime`
 * instead — those are true instants and should respect the reader's zone.
 */
export function formatDateISO(
  dateISO: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  const { year, month, day } = parseDateISO(dateISO);
  const instant = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(instant);
}

/**
 * The instant of 23:59:59.999 local time on the given calendar date in the
 * given timezone. DST-safe: the offset in force at end of that local day is used.
 */
export function endOfDayInTz(dateISO: string, tz: string): Date {
  const { year, month, day } = parseDateISO(dateISO);
  const zoned = new TZDate(year, month - 1, day, 23, 59, 59, 999, tz);
  return new Date(zoned.getTime());
}

/**
 * Adds working days to a calendar date (timezone-free pure-date math).
 * Steps forward one day at a time, skipping Saturdays, Sundays and the given
 * holidays (ISO `YYYY-MM-DD` strings). Day 1 is the first working day strictly
 * AFTER the start date — the start date itself never counts, whether or not it
 * is a working day.
 */
export function addWorkingDays(
  dateISO: string,
  days: number,
  holidays: ReadonlySet<string>,
): string {
  if (!Number.isInteger(days) || days < 0) {
    throw new RangeError(`addWorkingDays expects a non-negative integer, got: ${days}`);
  }
  const { year, month, day } = parseDateISO(dateISO);
  let ts = Date.UTC(year, month - 1, day);
  let remaining = days;
  while (remaining > 0) {
    ts += MS_PER_DAY;
    const current = new Date(ts);
    const dayOfWeek = current.getUTCDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue; // Sunday / Saturday
    const iso = formatDateParts(
      current.getUTCFullYear(),
      current.getUTCMonth() + 1,
      current.getUTCDate(),
    );
    if (holidays.has(iso)) continue;
    remaining -= 1;
  }
  const result = new Date(ts);
  return formatDateParts(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate());
}

/**
 * Adds calendar days (may be negative) to a calendar date —
 * timezone-free pure-date math.
 */
export function addDaysToDateISO(dateISO: string, days: number): string {
  if (!Number.isInteger(days)) {
    throw new RangeError(`addDaysToDateISO expects an integer, got: ${days}`);
  }
  const { year, month, day } = parseDateISO(dateISO);
  const result = new Date(Date.UTC(year, month - 1, day) + days * MS_PER_DAY);
  return formatDateParts(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate());
}

/**
 * ISO weekday index of a calendar date, Monday-first: 0 = Monday … 6 = Sunday.
 * Used for laying calendar dates onto Monday-first week grids.
 */
export function mondayIndexOfDateISO(dateISO: string): number {
  const { year, month, day } = parseDateISO(dateISO);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/**
 * Adds calendar months to a calendar date, clamping to the last day of the
 * target month when needed (2026-01-31 + 1 month → 2026-02-28).
 */
export function addMonthsToDateISO(dateISO: string, months: number): string {
  const { year, month, day } = parseDateISO(dateISO);
  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths - targetYear * 12 + 1; // 1–12
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return formatDateParts(targetYear, targetMonth, clampedDay);
}

/**
 * Adds calendar years to a calendar date, clamping Feb 29 to Feb 28 in
 * non-leap target years (used for statutory retention dates).
 */
export function addYearsToDateISO(dateISO: string, years: number): string {
  return addMonthsToDateISO(dateISO, years * 12);
}

/**
 * Calendar dates from `startISO` (inclusive) to `endExclusiveISO` (exclusive) —
 * the nights of a stay when start = arrival and end = departure/checkout day.
 * Timezone-free pure-date math; empty when the range is empty or inverted.
 */
export function eachDateISO(startISO: string, endExclusiveISO: string): string[] {
  const start = parseDateISO(startISO);
  parseDateISO(endExclusiveISO); // validate
  const dates: string[] = [];
  let ts = Date.UTC(start.year, start.month - 1, start.day);
  for (let i = 0; ; i++) {
    const d = new Date(ts);
    const iso = formatDateParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    if (iso >= endExclusiveISO) break;
    if (i > 10_000) throw new RangeError('eachDateISO: range too large');
    dates.push(iso);
    ts += MS_PER_DAY;
  }
  return dates;
}

/**
 * Completed years of age on a calendar date. Feb-29 birthdays follow
 * addYearsToDateISO clamping: the birthday counts on Feb 28 in non-leap years.
 */
export function ageOnDate(birthDateISO: string, onISO: string): number {
  const birth = parseDateISO(birthDateISO);
  const on = parseDateISO(onISO);
  let age = on.year - birth.year;
  if (onISO < addYearsToDateISO(birthDateISO, age)) age -= 1;
  return age;
}

/**
 * Number of FULL calendar months between two calendar dates
 * (date-fns `differenceInMonths` semantics: months only count once the
 * day-of-month anniversary — clamped to month end — has been reached).
 * Positive when `endISO` is after `startISO`.
 */
export function monthsBetween(startISO: string, endISO: string): number {
  const start = parseDateISO(startISO);
  const end = parseDateISO(endISO);
  let months = (end.year - start.year) * 12 + (end.month - start.month);
  if (months > 0 && endISO < addMonthsToDateISO(startISO, months)) {
    months -= 1;
  } else if (months < 0 && endISO > addMonthsToDateISO(startISO, months)) {
    months += 1;
  }
  return months;
}

/**
 * Parses free-form time-of-day input into canonical `HH:MM` (24h), or null.
 * Accepts `9`, `9:30`, `09.30`, `9h30`, `930`, `2130`, and an optional
 * am/pm suffix (`9:30pm`, `12 AM`). Timezone-free by design — a time-of-day
 * is a wall-clock hint, not an instant.
 */
export function parseTimeOfDay(input: string): string | null {
  const match = /^\s*(\d{1,4})(?:[:.h ](\d{1,2}))?\s*(?:([ap])\.?m?\.?)?\s*$/i.exec(input);
  if (!match) return null;
  const first = match[1] as string;

  let hours: number;
  let minutes: number;
  if (match[2] !== undefined) {
    hours = Number(first);
    minutes = Number(match[2]);
  } else if (first.length <= 2) {
    hours = Number(first);
    minutes = 0;
  } else {
    // bare "930" / "2130" — the trailing two digits are minutes
    hours = Number(first.slice(0, -2));
    minutes = Number(first.slice(-2));
  }

  const meridiem = match[3]?.toLowerCase();
  if (meridiem !== undefined) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'p' && hours !== 12) hours += 12;
    if (meridiem === 'a' && hours === 12) hours = 0;
  }
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
