import { describe, expect, it } from 'vitest';
import { localeForNationality } from '@/i18n/config';

describe('localeForNationality', () => {
  it('maps German-speaking nationalities to de', () => {
    expect(localeForNationality('AUT')).toBe('de');
    expect(localeForNationality('DEU')).toBe('de');
    expect(localeForNationality('CHE')).toBe('de');
    expect(localeForNationality('LIE')).toBe('de');
  });

  it('maps Czech nationality to cs', () => {
    expect(localeForNationality('CZE')).toBe('cs');
  });

  it('is case-insensitive', () => {
    expect(localeForNationality('aut')).toBe('de');
    expect(localeForNationality('cze')).toBe('cs');
  });

  it('defaults to en for other or unknown nationalities', () => {
    expect(localeForNationality('FRA')).toBe('en');
    expect(localeForNationality('USA')).toBe('en');
    expect(localeForNationality('SVK')).toBe('en');
  });

  it('defaults to en when the nationality is missing', () => {
    expect(localeForNationality(null)).toBe('en');
    expect(localeForNationality(undefined)).toBe('en');
    expect(localeForNationality('')).toBe('en');
  });
});
