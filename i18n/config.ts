// Client-safe locale constants — no server-only imports here, the
// LocaleSwitcher client component bundles this module.
export const LOCALES = ['de', 'cs', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'NEXT_LOCALE';

/** Native-language labels — intentionally not translated. */
export const LOCALE_NAMES: Record<Locale, string> = {
  de: 'Deutsch',
  cs: 'Čeština',
  en: 'English',
};

export function isLocale(value: string | undefined): value is Locale {
  return LOCALES.includes(value as Locale);
}

/**
 * Resolve the UI locale from a raw Cookie header — for code running outside
 * next-intl's request scope (e.g. Better Auth callbacks receiving a Request).
 */
export function localeFromCookieHeader(header: string | null | undefined): Locale {
  const value = header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LOCALE_COOKIE}=`))
    ?.slice(LOCALE_COOKIE.length + 1);
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Outbound mail follows the tenant country's language (no per-recipient locale yet). */
export function localeForCountry(country: 'AT' | 'CZ'): Locale {
  return country === 'AT' ? 'de' : 'cs';
}

// ISO 3166-1 alpha-3 nationalities whose guests get mail in a supported
// non-English language; everyone else defaults to English.
const GERMAN_NATIONALITIES = new Set(['AUT', 'DEU', 'CHE', 'LIE']);
const CZECH_NATIONALITIES = new Set(['CZE']);

/** Guest-facing mail follows the guest's nationality when known; default en. */
export function localeForNationality(nationality: string | null | undefined): Locale {
  if (!nationality) return DEFAULT_LOCALE;
  const code = nationality.toUpperCase();
  if (GERMAN_NATIONALITIES.has(code)) return 'de';
  if (CZECH_NATIONALITIES.has(code)) return 'cs';
  return DEFAULT_LOCALE;
}
