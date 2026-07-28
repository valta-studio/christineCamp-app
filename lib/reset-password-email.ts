import { createTranslator } from 'next-intl';
import { notificationMail } from '@/lib/emails/notification';
import type { Locale } from '@/i18n/config';
import type { Mail } from '@/lib/mail';
import cs from '@/messages/cs.json';
import de from '@/messages/de.json';
import en from '@/messages/en.json';

/**
 * Password-reset link email (Better Auth sendResetPassword). Sent in the
 * requester's UI language — the locale cookie travels with the reset request,
 * so the email matches the language the person was reading the form in.
 */
const MESSAGES = { de, cs, en } as const;

export function resetPasswordEmail(args: { to: string[]; locale: Locale; link: string }): Promise<Mail> {
  const t = createTranslator({
    locale: args.locale,
    messages: MESSAGES[args.locale],
    namespace: 'emails',
  });
  return notificationMail({
    to: args.to,
    locale: args.locale,
    subject: t('resetPassword.subject'),
    text: t('resetPassword.body', { link: args.link }),
    cta: { label: t('resetPassword.cta'), href: args.link },
  });
}
