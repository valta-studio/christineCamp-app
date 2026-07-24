import type { CheckStatus } from './types';

const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function charValue(char: string): number {
  const index = CHARSET.indexOf(char);
  // '<' — and anything outside the MRZ charset, which parseMrz rejects upfront —
  // counts as 0 so checkDigit stays total on raw input.
  return index === -1 ? 0 : index;
}

/** ICAO 9303 check digit: 7-3-1 weighted sum modulo 10, returned as a single character. */
export function checkDigit(field: string): string {
  let sum = 0;
  let weight = 7;
  for (const char of field) {
    sum += charValue(char) * weight;
    weight = weight === 7 ? 3 : weight === 3 ? 1 : 7;
  }
  return String(sum % 10);
}

export function verifyCheckDigit(field: string, digitChar: string): boolean {
  // Unused (all-filler) fields may carry '<' instead of a computed digit, e.g. the
  // TD3 personal number (ICAO 9303-4 note j); '0' also verifies since fillers sum to 0.
  if (digitChar === '<') return /^<*$/.test(field);
  return checkDigit(field) === digitChar;
}

export function checkStatus(passed: boolean): CheckStatus {
  return passed ? 'pass' : 'fail';
}

export function allChecksPass(statuses: CheckStatus[]): boolean {
  return statuses.every((status) => status !== 'fail');
}
