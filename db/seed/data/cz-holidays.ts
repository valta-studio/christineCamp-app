// Czech public holidays (státní + ostatní svátky, z. 245/2000 Sb.) 2024–2030.
// Fixed dates + movable Good Friday / Easter Monday (from Easter Sunday:
// 2024-03-31, 2025-04-20, 2026-04-05, 2027-03-28, 2028-04-16, 2029-04-01, 2030-04-21).

const FIXED: Array<{ md: string; nameCs: string }> = [
  { md: '01-01', nameCs: 'Den obnovy samostatného českého státu / Nový rok' },
  { md: '05-01', nameCs: 'Svátek práce' },
  { md: '05-08', nameCs: 'Den vítězství' },
  { md: '07-05', nameCs: 'Den slovanských věrozvěstů Cyrila a Metoděje' },
  { md: '07-06', nameCs: 'Den upálení mistra Jana Husa' },
  { md: '09-28', nameCs: 'Den české státnosti' },
  { md: '10-28', nameCs: 'Den vzniku samostatného československého státu' },
  { md: '11-17', nameCs: 'Den boje za svobodu a demokracii' },
  { md: '12-24', nameCs: 'Štědrý den' },
  { md: '12-25', nameCs: '1. svátek vánoční' },
  { md: '12-26', nameCs: '2. svátek vánoční' },
];

const EASTER: Array<{ goodFriday: string; easterMonday: string }> = [
  { goodFriday: '2024-03-29', easterMonday: '2024-04-01' },
  { goodFriday: '2025-04-18', easterMonday: '2025-04-21' },
  { goodFriday: '2026-04-03', easterMonday: '2026-04-06' },
  { goodFriday: '2027-03-26', easterMonday: '2027-03-29' },
  { goodFriday: '2028-04-14', easterMonday: '2028-04-17' },
  { goodFriday: '2029-03-30', easterMonday: '2029-04-02' },
  { goodFriday: '2030-04-19', easterMonday: '2030-04-22' },
];

export const CZ_HOLIDAYS: Array<{ day: string; nameCs: string }> = [
  ...Array.from({ length: 7 }, (_, i) => 2024 + i).flatMap((year) =>
    FIXED.map(({ md, nameCs }) => ({ day: `${year}-${md}`, nameCs })),
  ),
  ...EASTER.flatMap(({ goodFriday, easterMonday }) => [
    { day: goodFriday, nameCs: 'Velký pátek' },
    { day: easterMonday, nameCs: 'Velikonoční pondělí' },
  ]),
].sort((a, b) => a.day.localeCompare(b.day));
