/**
 * Czech public holidays (státní svátky + ostatní svátky per z. 245/2000 Sb.)
 * for 2024–2030, as ISO `YYYY-MM-DD` dates. Used by the CZ engine to compute
 * the 3-working-day police-report deadline (§101 z. 326/1999 Sb.).
 */

/** Fixed-date holidays, recurring every year (`MM-DD`). */
const FIXED_HOLIDAYS_MMDD: readonly string[] = [
  '01-01', // Den obnovy samostatného českého státu / Nový rok
  '05-01', // Svátek práce
  '05-08', // Den vítězství
  '07-05', // Den slovanských věrozvěstů Cyrila a Metoděje
  '07-06', // Den upálení mistra Jana Husa
  '09-28', // Den české státnosti
  '10-28', // Den vzniku samostatného československého státu
  '11-17', // Den boje za svobodu a demokracii
  '12-24', // Štědrý den
  '12-25', // 1. svátek vánoční
  '12-26', // 2. svátek vánoční
];

/**
 * Movable holidays: Velký pátek (Good Friday, Easter Sunday − 2 days) and
 * Velikonoční pondělí (Easter Monday, Easter Sunday + 1 day).
 * Gregorian Easter Sundays: 2024-03-31, 2025-04-20, 2026-04-05, 2027-03-28,
 * 2028-04-16, 2029-04-01, 2030-04-21.
 */
const EASTER_HOLIDAYS: readonly string[] = [
  '2024-03-29', '2024-04-01',
  '2025-04-18', '2025-04-21',
  '2026-04-03', '2026-04-06',
  '2027-03-26', '2027-03-29',
  '2028-04-14', '2028-04-17',
  '2029-03-30', '2029-04-02',
  '2030-04-19', '2030-04-22',
];

const YEARS = [2024, 2025, 2026, 2027, 2028, 2029, 2030] as const;

function buildCalendar(): ReadonlySet<string> {
  const holidays = new Set<string>();
  for (const year of YEARS) {
    for (const mmdd of FIXED_HOLIDAYS_MMDD) {
      holidays.add(`${year}-${mmdd}`);
    }
  }
  for (const date of EASTER_HOLIDAYS) {
    holidays.add(date);
  }
  return holidays;
}

/** All Czech public holidays 2024–2030 (11 fixed + 2 movable per year = 91 dates). */
export const CZ_HOLIDAYS_2024_2030: ReadonlySet<string> = buildCalendar();
