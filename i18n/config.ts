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

/** Outbound mail follows the tenant country's language (no per-recipient locale yet). */
export function localeForCountry(country: 'AT' | 'CZ'): Locale {
  return country === 'AT' ? 'de' : 'cs';
}
