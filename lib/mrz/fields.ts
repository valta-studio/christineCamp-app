import type { MrzDate, MrzSex } from './types';

/** Removes trailing '<' fillers; inner fillers are preserved. */
export function stripFillers(field: string): string {
  return field.replace(/<+$/, '');
}

export function parseName(field: string): {
  primaryIdentifier: string;
  secondaryIdentifiers: string[];
} {
  const trimmed = stripFillers(field);
  const separator = trimmed.indexOf('<<');
  const primaryRaw = separator === -1 ? trimmed : trimmed.slice(0, separator);
  const secondaryRaw = separator === -1 ? '' : trimmed.slice(separator + 2);
  return {
    // A single '<' inside the primary identifier joins name parts (e.g. VAN<DER<BERG).
    primaryIdentifier: nameParts(primaryRaw).join(' '),
    secondaryIdentifiers: nameParts(secondaryRaw),
  };
}

function nameParts(raw: string): string[] {
  return raw.split('<').filter((part) => part !== '');
}

export function decodeSex(char: string): MrzSex {
  if (char === 'M') return 'M';
  if (char === 'F') return 'F';
  return 'X'; // '<' (unspecified) and anything else
}

export function decodeBirthDate(raw: string, now: Date): MrzDate {
  const currentYy = now.getFullYear() % 100;
  // Sliding window: a two-digit birth year that would land in the future belongs
  // to the previous century.
  return decodeDate(raw, (yy) => (yy > currentYy ? 1900 : 2000));
}

export function decodeExpiryDate(raw: string): MrzDate {
  // Expiry century is fixed: no valid machine-readable travel document expires
  // before 2000, so YY always means 20YY.
  return decodeDate(raw, () => 2000);
}

function decodeDate(raw: string, centuryBase: (yy: number) => number): MrzDate {
  if (!/^\d{6}$/.test(raw)) return { iso: null, raw };
  const yy = Number(raw.slice(0, 2));
  const month = Number(raw.slice(2, 4));
  const day = Number(raw.slice(4, 6));
  if (month < 1 || month > 12 || day < 1 || day > 31) return { iso: null, raw };
  return { iso: `${centuryBase(yy) + yy}-${raw.slice(2, 4)}-${raw.slice(4, 6)}`, raw };
}

/**
 * ICAO 9303 permits a few non-ISO-3166 country codes; 'D' (Germany, written 'D<<')
 * is the one that appears on documents we actually read. Everything else passes
 * through unchanged — deliberately no full country table here.
 */
export function normalizeCountry(code: string): string {
  const stripped = stripFillers(code);
  return stripped === 'D' ? 'DEU' : stripped;
}
