import { createTranslator } from 'next-intl';
import { notificationMail } from '@/lib/emails/notification';
import type { Locale } from '@/i18n/config';
import type { Mail } from '@/lib/mail';
import { formatDateISO } from '@/lib/time';
import cs from '@/messages/cs.json';
import de from '@/messages/de.json';
import en from '@/messages/en.json';

/**
 * Pre-arrival self-check-in link email (task 2.5). Sent to the guest in their
 * own language (resolved from nationality by the caller); rendered outside a
 * request context via createTranslator (same pattern as jobs/emails.ts).
 */
const MESSAGES = { de, cs, en } as const;

export function appBaseUrl(): string {
  return process.env.APP_BASE_URL ?? process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
}

export function precheckinLinkEmail(args: {
  to: string[];
  locale: Locale;
  tenantName: string;
  bookingLabel: string;
  /** ISO `YYYY-MM-DD`; rendered in the mail locale's date format */
  arrivalDate: string;
  link: string;
}): Promise<Mail> {
  const t = createTranslator({
    locale: args.locale,
    messages: MESSAGES[args.locale],
    namespace: 'emails',
  });
  return notificationMail({
    to: args.to,
    locale: args.locale,
    subject: t('precheckinLink.subject', { tenantName: args.tenantName }),
    text: t('precheckinLink.body', {
      tenantName: args.tenantName,
      bookingLabel: args.bookingLabel,
      arrivalDate: formatDateISO(args.arrivalDate, args.locale),
      link: args.link,
    }),
    cta: { label: t('precheckinLink.cta'), href: args.link },
  });
}
