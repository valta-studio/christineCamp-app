import { describe, expect, it } from 'vitest';
import {
  decodeBirthDate,
  decodeExpiryDate,
  decodeSex,
  normalizeCountry,
  parseName,
  stripFillers,
} from '@/lib/mrz/fields';

const NOW = new Date('2026-07-16T00:00:00Z');

describe('stripFillers', () => {
  it('removes trailing fillers only', () => {
    expect(stripFillers('AB<12<<<')).toBe('AB<12');
    expect(stripFillers('<<<')).toBe('');
  });
});

describe('parseName', () => {
  it('splits primary and secondary identifiers', () => {
    expect(parseName('ERIKSSON<<ANNA<MARIA<<<<<<<')).toEqual({
      primaryIdentifier: 'ERIKSSON',
      secondaryIdentifiers: ['ANNA', 'MARIA'],
    });
  });

  it('turns single fillers inside the primary identifier into spaces', () => {
    expect(parseName('VAN<DER<BERG<<JAN<<<<')).toEqual({
      primaryIdentifier: 'VAN DER BERG',
      secondaryIdentifiers: ['JAN'],
    });
  });

  it('handles a name without secondary identifiers', () => {
    expect(parseName('ERIKSSON<<<<<<<<<<')).toEqual({
      primaryIdentifier: 'ERIKSSON',
      secondaryIdentifiers: [],
    });
  });

  it('drops empty parts produced by stray double fillers', () => {
    expect(parseName('DOE<<JOHN<<PAUL')).toEqual({
      primaryIdentifier: 'DOE',
      secondaryIdentifiers: ['JOHN', 'PAUL'],
    });
  });
});

describe('decodeSex', () => {
  it('maps M and F, everything else to X', () => {
    expect(decodeSex('M')).toBe('M');
    expect(decodeSex('F')).toBe('F');
    expect(decodeSex('<')).toBe('X');
  });
});

describe('decodeBirthDate', () => {
  it('infers the century with a sliding window against now', () => {
    expect(decodeBirthDate('740812', NOW).iso).toBe('1974-08-12');
    // Boundary at now = 2026: yy 26 is this year, yy 27 would be the future -> 1927.
    expect(decodeBirthDate('260101', NOW).iso).toBe('2026-01-01');
    expect(decodeBirthDate('270101', NOW).iso).toBe('1927-01-01');
  });

  it('returns iso null for non-numeric or wrong-length input, keeping raw', () => {
    expect(decodeBirthDate('74A812', NOW)).toEqual({ iso: null, raw: '74A812' });
    expect(decodeBirthDate('7408', NOW)).toEqual({ iso: null, raw: '7408' });
    expect(decodeBirthDate('<<<<<<', NOW)).toEqual({ iso: null, raw: '<<<<<<' });
  });

  it('returns iso null for out-of-range month or day', () => {
    expect(decodeBirthDate('740012', NOW).iso).toBeNull();
    expect(decodeBirthDate('741312', NOW).iso).toBeNull();
    expect(decodeBirthDate('740800', NOW).iso).toBeNull();
    expect(decodeBirthDate('740832', NOW).iso).toBeNull();
  });
});

describe('decodeExpiryDate', () => {
  it('always resolves to the 21st century', () => {
    expect(decodeExpiryDate('120415').iso).toBe('2012-04-15');
    expect(decodeExpiryDate('990101').iso).toBe('2099-01-01');
  });

  it('returns iso null for invalid values', () => {
    expect(decodeExpiryDate('991350').iso).toBeNull();
  });
});

describe('normalizeCountry', () => {
  it("normalizes the MRZ special code 'D' to DEU", () => {
    expect(normalizeCountry('D<<')).toBe('DEU');
  });

  it('passes other codes through with fillers stripped', () => {
    expect(normalizeCountry('AUT')).toBe('AUT');
    expect(normalizeCountry('UTO')).toBe('UTO');
  });
});
