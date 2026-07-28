import { describe, expect, it } from 'vitest';
import cs from '../../messages/cs.json';
import de from '../../messages/de.json';
import en from '../../messages/en.json';
import {
  accommodationTypeKey,
  accommodationTypeLabel,
  BUILT_IN_ACCOMMODATION_TYPES,
  mergeAccommodationOptions,
} from '../../lib/accommodation-types';

const SUGGESTIONS = { de, cs, en } as const;

describe('accommodationTypeKey', () => {
  // The alias table only works if it covers every label the app itself offers;
  // adding a locale or renaming a suggestion must fail here, not in the UI.
  for (const [locale, messages] of Object.entries(SUGGESTIONS)) {
    it.each(BUILT_IN_ACCOMMODATION_TYPES)(`maps the ${locale} label for %s`, (key) => {
      const label = messages.settings.accommodationSuggestions[key];
      expect(label).toBeTruthy();
      expect(accommodationTypeKey(label)).toBe(key);
    });
  }

  it('maps the seeded tenant labels', () => {
    // db/seed/index.ts — AT tenant (de) and CZ tenant (cs)
    expect(['Zelt', 'Wohnwagen', 'Kastenwagen', 'Hütte', 'Auto'].map(accommodationTypeKey)).toEqual([
      'tent',
      'caravan',
      'van',
      'cottage',
      'car',
    ]);
    expect(
      ['Stan', 'Karavan', 'Obytná dodávka', 'Chatka', 'Auto'].map(accommodationTypeKey),
    ).toEqual(['tent', 'caravan', 'van', 'cottage', 'car']);
  });

  it.each([
    ['  zelt ', 'tent'],
    ['HÜTTE', 'cottage'],
    ['hutte', 'cottage'],
    ['obytna  dodavka', 'van'],
  ])('is case-, accent- and whitespace-insensitive: %s', (label, key) => {
    expect(accommodationTypeKey(label)).toBe(key);
  });

  it.each(['Baumhaus', 'Glamping pod', 'Stanoviště u řeky', ''])(
    'leaves tenant-authored label %s unmapped',
    (label) => {
      expect(accommodationTypeKey(label)).toBeNull();
    },
  );
});

describe('accommodationTypeLabel', () => {
  const t = (key: string) => `translated:${key}`;

  it('translates a built-in label', () => {
    expect(accommodationTypeLabel('Zelt', t)).toBe('translated:tent');
  });

  it('passes an unknown label through untouched', () => {
    expect(accommodationTypeLabel('Baumhaus', t)).toBe('Baumhaus');
  });
});

describe('mergeAccommodationOptions', () => {
  it('keeps the configured list when nothing is selected', () => {
    expect(mergeAccommodationOptions(['Zelt', 'Auto'], [])).toEqual(['Zelt', 'Auto']);
  });

  it('appends a type the booking still carries after it left settings', () => {
    expect(mergeAccommodationOptions(['Zelt'], ['Baumhaus'])).toEqual(['Zelt', 'Baumhaus']);
  });

  it('collapses a cross-language duplicate onto the stored booking value', () => {
    // settings say 'Zelt', the booking stored 'Stan' — one option, still checked
    expect(mergeAccommodationOptions(['Zelt', 'Auto'], ['Stan'])).toEqual(['Stan', 'Auto']);
  });

  it('does not duplicate an exact match', () => {
    expect(mergeAccommodationOptions(['Zelt', 'Auto'], ['Zelt'])).toEqual(['Zelt', 'Auto']);
  });
});
