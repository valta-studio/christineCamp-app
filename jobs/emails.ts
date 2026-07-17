import { createTranslator } from 'next-intl';
import type { Locale } from '@/i18n/config';
import type { Mail } from '@/lib/mail';
import cs from '@/messages/cs.json';
import de from '@/messages/de.json';
import en from '@/messages/en.json';

/**
 * Alert emails go to the tenant's operators, so they follow the tenant
 * country's language (i18n convention: no hardcoded copy). Rendered outside a
 * request context via createTranslator; static imports keep the worker's
 * module resolution simple (no dynamic JSON imports under tsx).
 */
const MESSAGES = { de, cs, en } as const;

export function localeForCountry(country: 'AT' | 'CZ'): Locale {
  return country === 'AT' ? 'de' : 'cs';
}

function translator(locale: Locale) {
  return createTranslator({ locale, messages: MESSAGES[locale], namespace: 'emails' });
}

export function czEscalationEmail(args: {
  to: string[];
  locale: Locale;
  guestName: string;
  dueDateISO: string;
  tenantName: string;
  registerUrl: string;
}): Mail {
  const t = translator(args.locale);
  return {
    to: args.to,
    subject: t('czEscalation.subject', { guestName: args.guestName }),
    text: t('czEscalation.body', {
      guestName: args.guestName,
      dueDate: args.dueDateISO,
      tenantName: args.tenantName,
      registerUrl: args.registerUrl,
    }),
  };
}

export function atMissingRegisterEmail(args: {
  to: string[];
  locale: Locale;
  bookingLabel: string;
  arrivedAtISO: string;
  tenantName: string;
  checkinUrl: string;
}): Mail {
  const t = translator(args.locale);
  return {
    to: args.to,
    subject: t('atMissingRegister.subject', { bookingLabel: args.bookingLabel }),
    text: t('atMissingRegister.body', {
      bookingLabel: args.bookingLabel,
      arrivedAt: args.arrivedAtISO,
      tenantName: args.tenantName,
      checkinUrl: args.checkinUrl,
    }),
  };
}
