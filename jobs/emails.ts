import { createTranslator } from 'next-intl';
import { notificationMail } from '@/lib/emails/notification';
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

export { localeForCountry } from '@/i18n/config';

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
}): Promise<Mail> {
  const t = translator(args.locale);
  return notificationMail({
    to: args.to,
    locale: args.locale,
    subject: t('czEscalation.subject', { guestName: args.guestName }),
    text: t('czEscalation.body', {
      guestName: args.guestName,
      dueDate: args.dueDateISO,
      tenantName: args.tenantName,
      registerUrl: args.registerUrl,
    }),
    cta: { label: t('czEscalation.cta'), href: args.registerUrl },
  });
}

export function atMissingRegisterEmail(args: {
  to: string[];
  locale: Locale;
  bookingLabel: string;
  arrivedAtISO: string;
  tenantName: string;
  checkinUrl: string;
}): Promise<Mail> {
  const t = translator(args.locale);
  return notificationMail({
    to: args.to,
    locale: args.locale,
    subject: t('atMissingRegister.subject', { bookingLabel: args.bookingLabel }),
    text: t('atMissingRegister.body', {
      bookingLabel: args.bookingLabel,
      arrivedAt: args.arrivedAtISO,
      tenantName: args.tenantName,
      checkinUrl: args.checkinUrl,
    }),
    cta: { label: t('atMissingRegister.cta'), href: args.checkinUrl },
  });
}
