import { createTranslator } from 'next-intl';
import { notificationMail } from '@/lib/emails/notification';
import type { Locale } from '@/i18n/config';
import type { Mail } from '@/lib/mail';
import cs from '@/messages/cs.json';
import de from '@/messages/de.json';
import en from '@/messages/en.json';

/**
 * Team invite link email, in the tenant country's language (same pattern as
 * lib/precheckin-email.ts). The plaintext token travels only here.
 */
const MESSAGES = { de, cs, en } as const;

export function teamInviteEmail(args: {
  to: string[];
  locale: Locale;
  tenantName: string;
  inviterEmail: string;
  role: string;
  link: string;
}): Promise<Mail> {
  const t = createTranslator({ locale: args.locale, messages: MESSAGES[args.locale] });
  return notificationMail({
    to: args.to,
    locale: args.locale,
    subject: t('emails.teamInvite.subject', { tenantName: args.tenantName }),
    text: t('emails.teamInvite.body', {
      tenantName: args.tenantName,
      inviterEmail: args.inviterEmail,
      role: t(`team.roles.${args.role}` as Parameters<typeof t>[0]),
      link: args.link,
    }),
    cta: { label: t('emails.teamInvite.cta'), href: args.link },
  });
}
