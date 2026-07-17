import { describe, expect, it } from 'vitest';
import cs from '../../../messages/cs.json';
import de from '../../../messages/de.json';
import en from '../../../messages/en.json';
import { DEFAULT_LOCALE, isLocale, LOCALE_NAMES, LOCALES } from '../../../i18n/config';

describe('isLocale', () => {
  it.each(LOCALES)('accepts supported locale %s', (locale) => {
    expect(isLocale(locale)).toBe(true);
  });

  it.each(['sk', 'EN', 'de-AT', '', undefined])('rejects %s', (value) => {
    expect(isLocale(value as string | undefined)).toBe(false);
  });
});

describe('locale config', () => {
  it('default locale is a supported locale with a display name', () => {
    expect(isLocale(DEFAULT_LOCALE)).toBe(true);
    for (const locale of LOCALES) {
      expect(LOCALE_NAMES[locale]).toBeTruthy();
    }
  });
});

/** Flattens nested message objects to dotted key paths. */
function keyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'object' && value !== null
      ? keyPaths(value as Record<string, unknown>, path)
      : [path];
  });
}

describe('message files', () => {
  // Every locale must translate exactly the same keys — a key present in one
  // file but not another renders as the raw key path in that language.
  it('de, cs and en have identical key sets', () => {
    const enKeys = keyPaths(en).sort();
    expect(keyPaths(de).sort()).toEqual(enKeys);
    expect(keyPaths(cs).sort()).toEqual(enKeys);
  });
});
